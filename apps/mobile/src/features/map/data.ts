import type { ApiOutputs } from "@ruta/contracts";
import type { MunicipalBoundaries } from "@ruta/shared/boundaries";
import { PROVINCE_BOUNDS } from "@ruta/shared/geo";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { withOfflineFallback } from "@/features/offline/fallback";
import {
  offlineBoundaries,
  offlinePlaceCollection,
  offlineRoutes,
} from "@/features/offline/store";
import { useHiddenTargets } from "@/features/safety/hidden-targets";
import { api, orpc } from "@/lib/api";
import { API_ORIGIN } from "@/lib/config";

export type TrafficReport = ApiOutputs["traffic"]["active"][number];
export type EcoRoute = ApiOutputs["routes"]["browse"]["items"][number];

const [WEST, SOUTH, EAST, NORTH] = PROVINCE_BOUNDS;

/**
 * The province plus a margin, so a report on a border road is not cut off.
 * One fixed box for a province of three towns: the payload stays small and
 * the cache key stays the same, so an optimistic answer can edit it.
 */
export const TRAFFIC_INPUT = {
  west: WEST - 0.1,
  south: SOUTH - 0.1,
  east: EAST + 0.1,
  north: NORTH + 0.1,
  limit: 200,
};

export const trafficQueryKey = () =>
  orpc.traffic.active.queryKey({ input: TRAFFIC_INPUT });

/**
 * Live road notices, refreshed every minute while the map is open. Only the
 * active ones: a road neighbours say is open again leaves the map.
 */
export function useTraffic(enabled: boolean) {
  const hidden = useHiddenTargets();
  const select = useCallback(
    (reports: ApiOutputs["traffic"]["active"]) =>
      reports.filter(
        (report) => report.state === "active" && !hidden.traffic.has(report.id),
      ),
    [hidden.traffic],
  );
  return useQuery({
    ...orpc.traffic.active.queryOptions({ input: TRAFFIC_INPUT }),
    enabled,
    refetchInterval: enabled ? 60_000 : false,
    select,
  });
}

/**
 * Published eco routes, as the map's start pins and sheets read them. A
 * failure leaves the map without routes; it still opens.
 */
export function useMapRoutes() {
  const hidden = useHiddenTargets();
  const select = useCallback(
    (data: { items: EcoRoute[] }) =>
      data.items.filter(
        (route) => route.path.length > 1 && !hidden.routes.has(route.id),
      ),
    [hidden.routes],
  );
  return useQuery({
    // Spread: the saved copy is the same shape, not the tagged output type.
    queryKey: [...orpc.routes.browse.queryKey({ input: { limit: 100 } })],
    queryFn: withOfflineFallback(
      () => api.routes.browse({ limit: 100 }),
      async () => {
        const items = await offlineRoutes();
        return items.length > 0 ? { items, total: items.length } : null;
      },
    ),
    staleTime: 5 * 60_000,
    select,
  });
}

/** Municipality names by id, for the town fact on rows and sheets. */
export function useMunicipalityNames(): ReadonlyMap<string, string> {
  const query = useQuery({
    queryKey: [...orpc.municipalities.list.queryKey()],
    queryFn: withOfflineFallback(
      () => api.municipalities.list(),
      async () => {
        const saved = await offlineBoundaries();
        return saved
          ? saved.features.map((feature) => ({
              id: feature.properties.id,
              name: feature.properties.name,
              center: null,
            }))
          : null;
      },
    ),
    staleTime: 24 * 60 * 60_000,
  });
  return useMemo(
    () => new Map((query.data ?? []).map((item) => [item.id, item.name])),
    [query.data],
  );
}

/** A published place as the map layer receives it. */
export type PlaceFeatureProperties = {
  id: string;
  slug: string;
  name: string;
  category: string;
  categoryName: string;
  municipality: string;
  color: string;
  icon: string;
  thumb?: string | null;
  thumbnailUrl?: string | null;
  thumbnailSource?: "app" | "google" | null;
};

export type PlaceFeature = GeoJSON.Feature<
  GeoJSON.Point,
  PlaceFeatureProperties
>;
export type PlaceCollection = GeoJSON.FeatureCollection<
  GeoJSON.Point,
  PlaceFeatureProperties
>;

export type Boundaries = MunicipalBoundaries & {
  features: Array<
    MunicipalBoundaries["features"][number] & { type: "Feature" }
  >;
};

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API_ORIGIN}${path}`);
  if (!response.ok) {
    throw Object.assign(new Error(`GET ${path} failed`), {
      status: response.status,
    });
  }
  return (await response.json()) as T;
}

/**
 * Every published place, as one small GeoJSON payload: a province's worth of
 * points is cheaper as a single cached response than as a tile pyramid.
 */
export function usePlaceCollection() {
  const hidden = useHiddenTargets();
  const select = useCallback(
    (collection: PlaceCollection & { savedCopyAt?: string }) =>
      hidden.places.size === 0
        ? collection
        : {
            ...collection,
            features: collection.features.filter(
              (feature) => !hidden.places.has(feature.properties.slug),
            ),
          },
    [hidden.places],
  );
  return useQuery({
    queryKey: ["map", "places"],
    queryFn: withOfflineFallback(
      () => getJson<PlaceCollection>("/api/places/geojson"),
      offlinePlaceCollection,
    ),
    staleTime: 5 * 60_000,
    select,
  });
}

/**
 * The three municipal polygons plus the province outline. The map no longer
 * draws them; the location picker reads them to name the town under its pin.
 */
export function useBoundaries() {
  return useQuery({
    queryKey: ["map", "boundaries"],
    queryFn: withOfflineFallback(
      () => getJson<Boundaries>("/api/municipalities/boundaries"),
      async () => (await offlineBoundaries()) as Boundaries | null,
    ),
    staleTime: 24 * 60 * 60_000,
  });
}

export type CategorySummary = {
  id: string;
  name: string;
  icon: string;
  color: string;
  count: number;
};

/** The categories that actually have places, most populated first. */
export function categoriesOf(
  collection: PlaceCollection | undefined,
): CategorySummary[] {
  const byId = new Map<string, CategorySummary>();
  for (const { properties } of collection?.features ?? []) {
    const existing = byId.get(properties.category);
    if (existing) existing.count += 1;
    else
      byId.set(properties.category, {
        id: properties.category,
        name: properties.categoryName,
        icon: properties.icon,
        color: properties.color,
        count: 1,
      });
  }
  return [...byId.values()].sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name),
  );
}

/** A place's position as `{ lng, lat }`. */
export function placePoint(place: PlaceFeature): { lng: number; lat: number } {
  const [lng = 0, lat = 0] = place.geometry.coordinates;
  return { lng, lat };
}

/** A place from its detail, for a link to a place the loaded list lacks. */
export function placeFeatureFromDetail(
  detail: ApiOutputs["places"]["detail"],
): PlaceFeature {
  return {
    type: "Feature",
    id: detail.id,
    geometry: {
      type: "Point",
      coordinates: [detail.location.lng, detail.location.lat],
    },
    properties: {
      id: detail.id,
      slug: detail.slug,
      name: detail.name,
      category: detail.category.id,
      categoryName: detail.category.name,
      municipality: detail.municipality.id,
      color: detail.category.color,
      icon: detail.category.icon,
      thumbnailUrl: detail.thumbnailUrl ?? detail.photos[0] ?? detail.imageUrl,
      thumbnailSource: detail.thumbnailSource ?? null,
    },
  };
}

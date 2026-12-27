import type { ActiveTrafficInput, ApiOutputs } from "@ruta/contracts";
import type { MunicipalBoundaries } from "@ruta/shared/boundaries";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { withOfflineFallback } from "@/features/offline/fallback";
import {
  offlineBoundaries,
  offlinePlaceCollection,
  offlineRouteById,
  offlineRoutes,
} from "@/features/offline/store";
import { useHiddenTargets } from "@/features/safety/hidden-targets";
import { api, orpc } from "@/lib/api";
import { API_ORIGIN } from "@/lib/config";

export const SABANETA = { lng: -71.3414, lat: 19.4772 } as const;

export type TrafficReport = ApiOutputs["traffic"]["active"][number];
export type EcoRoute = ApiOutputs["routes"]["browse"]["items"][number];

export type Viewport = Omit<ActiveTrafficInput, "limit">;
const EMPTY_VIEW: ActiveTrafficInput = {
  west: 0,
  south: 0,
  east: 0,
  north: 0,
  limit: 100,
};

export function useTraffic(viewport: Viewport | null, enabled: boolean) {
  const [input, setInput] = useState<ActiveTrafficInput | null>(null);
  const [lastGood, setLastGood] = useState<ActiveTrafficInput | null>(null);
  useEffect(() => {
    if (!viewport || !enabled) return;
    const { west, south, east, north } = viewport;
    if (
      input &&
      west >= input.west &&
      south >= input.south &&
      east <= input.east &&
      north <= input.north
    )
      return;
    const x = (east - west) * 0.25;
    const y = (north - south) * 0.25;
    const timer = setTimeout(
      () =>
        setInput({
          west: Math.max(-180, west - x),
          south: Math.max(-90, south - y),
          east: Math.min(180, east + x),
          north: Math.min(90, north + y),
          limit: 100,
        }),
      input ? 400 : 0,
    );
    return () => clearTimeout(timer);
  }, [enabled, input, viewport]);
  const hidden = useHiddenTargets();
  const select = useCallback(
    (reports: ApiOutputs["traffic"]["active"]) =>
      reports.filter(
        (report) => report.state === "active" && !hidden.traffic.has(report.id),
      ),
    [hidden.traffic],
  );
  const reports = useQuery({
    ...orpc.traffic.active.queryOptions({ input: input ?? EMPTY_VIEW }),
    enabled: enabled && input !== null,
    placeholderData: keepPreviousData,
    refetchInterval: enabled ? 60_000 : false,
    select,
  });
  const previous = useQuery({
    ...orpc.traffic.active.queryOptions({ input: lastGood ?? EMPTY_VIEW }),
    enabled: false,
    select,
  });
  useEffect(() => {
    if (input && reports.isSuccess && !reports.isPlaceholderData)
      setLastGood(input);
  }, [input, reports.isSuccess, reports.isPlaceholderData]);
  return reports.data ?? previous.data;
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
        (route) =>
          route.status === "published" &&
          route.path.length > 1 &&
          !hidden.routes.has(route.id),
      ),
    [hidden.routes],
  );
  return useQuery({
    // Spread: the saved copy is the same shape, not the tagged output type.
    queryKey: [...orpc.routes.browse.queryKey({ input: { limit: 100 } })],
    networkMode: "always",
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

export function routeDetailOptions(id: string) {
  return {
    queryKey: [...orpc.routes.detail.queryKey({ input: { id } })],
    networkMode: "always" as const,
    queryFn: withOfflineFallback(
      () => api.routes.detail({ id }),
      () => offlineRouteById(id),
    ),
  };
}

/** Municipality names by id, for the town fact on rows and sheets. */
export function useMunicipalityNames(): ReadonlyMap<string, string> {
  const query = useQuery({
    queryKey: [...orpc.municipalities.list.queryKey()],
    networkMode: "always",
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
type PlaceFeatureProperties = {
  id: string;
  slug: string;
  name: string;
  category: string;
  categoryName: string;
  municipality: string;
  color: string;
  icon: string;
  /** Its address, or the nearest named road: tells look-alike names apart. */
  street?: string | null;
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

type Boundaries = MunicipalBoundaries & {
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

/** How often a failed place load tries again on its own. */
const FAILED_RETRY = 20_000;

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
    networkMode: "always",
    queryFn: withOfflineFallback(
      () => getJson<PlaceCollection>("/api/places/geojson"),
      offlinePlaceCollection,
    ),
    staleTime: 5 * 60_000,
    // A failed load keeps trying while the map shows its banner, so the
    // banner leaves by itself once the server is back.
    refetchInterval: (query) =>
      query.state.status === "error" ? FAILED_RETRY : false,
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
    networkMode: "always",
    queryFn: withOfflineFallback(
      () => getJson<Boundaries>("/api/municipalities/boundaries"),
      async () => (await offlineBoundaries()) as Boundaries | null,
    ),
    staleTime: 24 * 60 * 60_000,
  });
}

type CategorySummary = {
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
  detail: Pick<
    ApiOutputs["places"]["detail"],
    | "id"
    | "slug"
    | "name"
    | "location"
    | "category"
    | "municipality"
    | "thumbnailUrl"
    | "thumbnailSource"
    | "photos"
    | "imageUrl"
  >,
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

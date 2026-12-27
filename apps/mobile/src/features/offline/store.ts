import {
  type EcoRoute,
  type OfflineBoundaries,
  type OfflineCategory,
  type OfflinePlace,
  offlineBoundariesSchema,
  offlineBoundsSchema,
  offlineCategorySchema,
  offlinePlaceSchema,
  routeOutput,
} from "@ruta/contracts";
import { OFFLINE_PROVINCE_BOUNDS } from "@ruta/shared/geo";
import * as Network from "expo-network";
import { useEffect, useSyncExternalStore } from "react";
import { z } from "zod";
import type { PlaceCollection } from "@/features/map/data";
import { API_ORIGIN } from "@/lib/config";
import { getOfflineDb, withOfflineWrite } from "./db";
import {
  type DownloadProgress,
  fetchAndValidateOfflineSnapshot,
  OfflineValidationError,
  type OfflineValidationErrorCode,
} from "./validate";

export type { OfflineValidationErrorCode } from "./validate";

const CLEAR_SNAPSHOT = `
  DELETE FROM offline_fts;
  DELETE FROM offline_places;
  DELETE FROM offline_routes;
  DELETE FROM offline_roads;
  DELETE FROM offline_meta;
`;

type OfflineSnapshotMeta = {
  version: string;
  generatedAt: string;
  downloadedAt: string;
  sha256: string;
  sizeBytes: number;
  bounds: [number, number, number, number];
  placeCount: number;
  routeCount: number;
  roadCount: number;
};

type MetaRow = {
  version: string;
  generated_at: string;
  downloaded_at: string;
  sha256: string;
  size_bytes: number;
  bounds_json: string;
  place_count: number;
  route_count: number;
  road_count: number;
};

type StoreState = {
  initialized: boolean;
  snapshot: OfflineSnapshotMeta | null;
  downloading: boolean;
  progress: DownloadProgress | null;
  error: OfflineValidationErrorCode | null;
};

let state: StoreState = {
  initialized: false,
  snapshot: null,
  downloading: false,
  progress: null,
  error: null,
};

const listeners = new Set<() => void>();
let initPromise: Promise<OfflineSnapshotMeta | null> | undefined;
let activeDownload: Promise<OfflineSnapshotMeta> | undefined;

function setState(patch: Partial<StoreState>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) {
    listener();
  }
}

function rowToMeta(row: MetaRow): OfflineSnapshotMeta {
  const parsedBounds = offlineBoundsSchema.safeParse(
    JSON.parse(row.bounds_json),
  );
  return {
    version: row.version,
    generatedAt: row.generated_at,
    downloadedAt: row.downloaded_at,
    sha256: row.sha256,
    sizeBytes: row.size_bytes,
    bounds: parsedBounds.success ? parsedBounds.data : OFFLINE_PROVINCE_BOUNDS,
    placeCount: row.place_count,
    routeCount: row.route_count,
    roadCount: row.road_count,
  };
}

/** Reads the currently active snapshot metadata from SQLite, if any. */
export async function getOfflineMeta(): Promise<OfflineSnapshotMeta | null> {
  const db = await getOfflineDb();
  const row = await db.getFirstAsync<MetaRow>(
    `SELECT version, generated_at, downloaded_at, sha256, size_bytes, bounds_json, place_count, route_count, road_count
     FROM offline_meta
     WHERE slot = 1`,
  );
  const meta = row ? rowToMeta(row) : null;
  setState({ initialized: true, snapshot: meta });
  return meta;
}

function ensureInitialized(): Promise<OfflineSnapshotMeta | null> {
  initPromise ??= getOfflineMeta().catch(() => {
    setState({ initialized: true });
    return null;
  });
  return initPromise;
}

/**
 * Downloads the current offline manifest and snapshot, validates its origin,
 * byte length, SHA-256 checksum, and schema v1, and atomically swaps the
 * SQLite tables + FTS5 index inside one transaction.
 *
 * Any failure before or during the transaction leaves the previous valid
 * snapshot untouched.
 */
function downloadOfflineSnapshot(): Promise<OfflineSnapshotMeta> {
  if (activeDownload) return activeDownload;

  const reportProgress = (progress: DownloadProgress) => setState({ progress });

  setState({
    downloading: true,
    error: null,
    progress: { stage: "fetching_manifest", fraction: 0.02 },
  });

  activeDownload = (async () => {
    try {
      const { manifest, snapshot } = await fetchAndValidateOfflineSnapshot(
        API_ORIGIN,
        reportProgress,
      );

      reportProgress({
        stage: "indexing",
        fraction: 0.8,
        loadedBytes: manifest.snapshotBytes,
        totalBytes: manifest.snapshotBytes,
      });

      const downloadedAt = new Date().toISOString();

      await withOfflineWrite(async (db) => {
        await db.withTransactionAsync(async () => {
          await db.execAsync(CLEAR_SNAPSHOT);

          const insertPlace = await db.prepareAsync(
            `INSERT INTO offline_places (
              id, slug, name, category_id, category_name, municipality_id, municipality_name, payload_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          );
          const insertFts = await db.prepareAsync(
            `INSERT INTO offline_fts (
              entity_kind, entity_id, name, category_name, municipality_name, road_name
            ) VALUES (?, ?, ?, ?, ?, ?)`,
          );

          try {
            for (const place of snapshot.places) {
              await insertPlace.executeAsync([
                place.id,
                place.slug,
                place.name,
                place.category.id,
                place.category.name,
                place.municipality.id,
                place.municipality.name,
                JSON.stringify(place),
              ]);
              await insertFts.executeAsync([
                "place",
                place.id,
                place.name,
                place.category.name,
                place.municipality.name,
                place.address ?? "",
              ]);
            }

            reportProgress({
              stage: "indexing",
              fraction: 0.88,
              loadedBytes: manifest.snapshotBytes,
              totalBytes: manifest.snapshotBytes,
            });

            const insertRoute = await db.prepareAsync(
              `INSERT INTO offline_routes (
                id, municipality_id, difficulty, name, payload_json
              ) VALUES (?, ?, ?, ?, ?)`,
            );
            try {
              for (const route of snapshot.routes) {
                await insertRoute.executeAsync([
                  route.id,
                  route.municipalityId,
                  route.difficulty,
                  route.name,
                  JSON.stringify(route),
                ]);
              }
            } finally {
              await insertRoute.finalizeAsync();
            }

            reportProgress({
              stage: "indexing",
              fraction: 0.93,
              loadedBytes: manifest.snapshotBytes,
              totalBytes: manifest.snapshotBytes,
            });

            const insertRoad = await db.prepareAsync(
              `INSERT INTO offline_roads (
                id, name, kind, min_lng, min_lat, max_lng, max_lat, payload_json
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            );
            try {
              for (const road of snapshot.roads) {
                let minLng = Number.POSITIVE_INFINITY;
                let minLat = Number.POSITIVE_INFINITY;
                let maxLng = Number.NEGATIVE_INFINITY;
                let maxLat = Number.NEGATIVE_INFINITY;
                for (const pt of road.path) {
                  if (pt.lng < minLng) minLng = pt.lng;
                  if (pt.lat < minLat) minLat = pt.lat;
                  if (pt.lng > maxLng) maxLng = pt.lng;
                  if (pt.lat > maxLat) maxLat = pt.lat;
                }
                await insertRoad.executeAsync([
                  road.id,
                  road.name,
                  road.kind,
                  minLng,
                  minLat,
                  maxLng,
                  maxLat,
                  JSON.stringify(road),
                ]);
                if (road.name) {
                  await insertFts.executeAsync([
                    "road",
                    road.id,
                    road.name,
                    "",
                    "",
                    road.name,
                  ]);
                }
              }
            } finally {
              await insertRoad.finalizeAsync();
            }
          } finally {
            await insertPlace.finalizeAsync();
            await insertFts.finalizeAsync();
          }

          await db.runAsync(
            `INSERT INTO offline_meta (
              slot, version, generated_at, downloaded_at, sha256, size_bytes,
              bounds_json, boundaries_json, categories_json,
              place_count, route_count, road_count
            ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              manifest.version,
              manifest.generatedAt,
              downloadedAt,
              manifest.snapshotSha256,
              manifest.snapshotBytes,
              JSON.stringify(manifest.bounds),
              JSON.stringify(snapshot.boundaries),
              JSON.stringify(snapshot.categories),
              snapshot.places.length,
              snapshot.routes.length,
              snapshot.roads.length,
            ],
          );
        });
      });

      const meta: OfflineSnapshotMeta = {
        version: manifest.version,
        generatedAt: manifest.generatedAt,
        downloadedAt,
        sha256: manifest.snapshotSha256,
        sizeBytes: manifest.snapshotBytes,
        bounds: manifest.bounds,
        placeCount: snapshot.places.length,
        routeCount: snapshot.routes.length,
        roadCount: snapshot.roads.length,
      };

      setState({
        initialized: true,
        snapshot: meta,
        downloading: false,
        progress: null,
        error: null,
      });
      return meta;
    } catch (error) {
      const code: OfflineValidationErrorCode =
        error instanceof OfflineValidationError ? error.code : "network";
      setState({
        downloading: false,
        progress: null,
        error: code,
      });
      throw error;
    } finally {
      activeDownload = undefined;
    }
  })();

  return activeDownload;
}

/**
 * Removes the downloaded public snapshot and FTS5 index from SQLite while
 * preserving any queued outbox contributions.
 */
async function removeOfflineSnapshot(): Promise<void> {
  await withOfflineWrite(async (db) => {
    await db.withTransactionAsync(async () => {
      await db.execAsync(CLEAR_SNAPSHOT);
    });
  });
  setState({
    initialized: true,
    snapshot: null,
    error: null,
    progress: null,
  });
}

function buildFtsMatchQuery(rawQuery: string): string | null {
  const tokens = rawQuery.trim().match(/[\p{L}\p{N}]+/gu);
  return tokens?.map((token) => `"${token}"*`).join(" AND ") ?? null;
}

type PayloadRow = { payload_json: string };

function parsePayloads<T>(rows: PayloadRow[], schema: z.ZodType<T>): T[] {
  return rows.flatMap((row) => {
    const parsed = schema.safeParse(JSON.parse(row.payload_json));
    return parsed.success ? [parsed.data] : [];
  });
}

/** Matches place names, categories, municipalities and street addresses. */
export async function offlineSearch(query: string): Promise<OfflinePlace[]> {
  const matchExpr = buildFtsMatchQuery(query);
  if (!matchExpr) return offlinePlaces();

  const db = await getOfflineDb();
  const rows = await db.getAllAsync<PayloadRow>(
    `SELECT p.payload_json
     FROM offline_fts f
     INNER JOIN offline_places p ON p.id = f.entity_id
     WHERE f.entity_kind = 'place' AND offline_fts MATCH ?
     ORDER BY bm25(offline_fts), p.name ASC
     LIMIT ?`,
    [matchExpr, 100],
  );
  return parsePayloads(rows, offlinePlaceSchema);
}

async function offlinePlaces(): Promise<OfflinePlace[]> {
  const db = await getOfflineDb();
  const rows = await db.getAllAsync<PayloadRow>(
    "SELECT payload_json FROM offline_places ORDER BY name ASC",
  );
  return parsePayloads(rows, offlinePlaceSchema);
}

/** Reads a single downloaded place or business by slug. */
export async function offlinePlaceBySlug(
  slug: string,
): Promise<OfflinePlace | null> {
  const db = await getOfflineDb();
  const row = await db.getFirstAsync<PayloadRow>(
    "SELECT payload_json FROM offline_places WHERE slug = ?",
    [slug],
  );
  if (!row) return null;
  const parsed = offlinePlaceSchema.safeParse(JSON.parse(row.payload_json));
  return parsed.success ? parsed.data : null;
}

/**
 * Projects downloaded places into the GeoJSON `PlaceCollection` shape used by
 * `features/map/data.ts`.
 */
export async function offlinePlaceCollection(): Promise<PlaceCollection> {
  const places = await offlinePlaces();
  return {
    type: "FeatureCollection",
    features: places.map((place) => ({
      type: "Feature" as const,
      id: place.id,
      geometry: {
        type: "Point" as const,
        coordinates: [place.location.lng, place.location.lat],
      },
      properties: {
        id: place.id,
        slug: place.slug,
        name: place.name,
        category: place.category.id,
        categoryName: place.category.name,
        municipality: place.municipality.id,
        color: place.category.color,
        icon: place.category.icon,
      },
    })),
  };
}

/** Reads all downloaded active categories from the active snapshot. */
export async function offlineCategories(): Promise<OfflineCategory[]> {
  const db = await getOfflineDb();
  const row = await db.getFirstAsync<{ categories_json: string }>(
    "SELECT categories_json FROM offline_meta WHERE slot = 1",
  );
  if (!row) return [];
  const parsed = z
    .array(offlineCategorySchema)
    .safeParse(JSON.parse(row.categories_json));
  return parsed.success ? parsed.data : [];
}

export async function offlineRoutes(): Promise<EcoRoute[]> {
  const db = await getOfflineDb();
  const rows = await db.getAllAsync<PayloadRow>(
    "SELECT payload_json FROM offline_routes ORDER BY name ASC",
  );
  return parsePayloads(rows, routeOutput);
}

/** Reads a single downloaded ecotourism route by ID. */
export async function offlineRouteById(id: string): Promise<EcoRoute | null> {
  const db = await getOfflineDb();
  const row = await db.getFirstAsync<PayloadRow>(
    "SELECT payload_json FROM offline_routes WHERE id = ?",
    [id],
  );
  if (!row) return null;
  const parsed = routeOutput.safeParse(JSON.parse(row.payload_json));
  return parsed.success ? parsed.data : null;
}

/**
 * Reads the downloaded municipal boundary FeatureCollection (`features`,
 * `province`, `outside`) from SQLite, or `null` if no snapshot is stored.
 */
export async function offlineBoundaries(): Promise<OfflineBoundaries | null> {
  const db = await getOfflineDb();
  const row = await db.getFirstAsync<{ boundaries_json: string }>(
    "SELECT boundaries_json FROM offline_meta WHERE slot = 1",
  );
  if (!row) return null;
  const parsed = offlineBoundariesSchema.safeParse(
    JSON.parse(row.boundaries_json),
  );
  return parsed.success ? parsed.data : null;
}

/**
 * Reactive hook for offline readiness, network connectivity, and snapshot
 * download/remove actions.
 */
export function useOfflineStatus() {
  const store = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );
  const network = Network.useNetworkState();

  useEffect(() => {
    void ensureInitialized();
  }, []);

  const isOnline =
    network.isConnected !== false && network.isInternetReachable !== false;
  const isMetered =
    isOnline &&
    network.type !== Network.NetworkStateType.WIFI &&
    network.type !== Network.NetworkStateType.ETHERNET;

  return {
    ready: store.snapshot !== null,
    snapshot: store.snapshot,
    loading: !store.initialized,
    downloading: store.downloading,
    progress: store.progress,
    error: store.error,
    isOffline: !isOnline,
    isMetered,
    download: downloadOfflineSnapshot,
    remove: removeOfflineSnapshot,
  };
}

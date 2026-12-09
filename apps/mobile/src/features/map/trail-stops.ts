import { type LngLat, TrailPath } from "./trail-path";

/** How far off the path a place may stand and still count as a stop. */
export const STOP_REACH = 160;
/** Two stops closer than this along the path are one: the nearer to the path stays. */
export const STOP_SPACING = 200;
/** A place this close to the start or the end along the path names that end. */
export const STOP_ENDS = 150;
/** A place must lie at least this far along from either end to be a middle stop. */
const END_CLEARANCE = 40;
/** The kinds of place a walker stops at. Banks, offices and workshops are not stops. */
export const STOP_KINDS: ReadonlySet<string> = new Set([
  "comedor",
  "colmado",
  "cultura",
  "hospedaje",
  "parque",
  "farmacia",
  "salud",
]);

export type TrailRoute = { id: string; path: readonly LngLat[] };

export type TrailPlace = {
  id: string;
  name: string;
  categoryId: string;
  icon: string;
  color: string;
  lng: number;
  lat: number;
};

export type TrailStop = {
  id: string;
  kind: "start" | "place" | "end";
  /** Null for an end not named after a place: the caller says "Inicio" or "Final". */
  name: string | null;
  lng: number;
  lat: number;
  /** Metres along the path from the start. */
  along: number;
  placeId: string | null;
  icon: string | null;
  color: string | null;
};

/**
 * A route's stops: its own start and end plus the places on the way (within
 * `STOP_REACH` of the path), in the order the walk reaches them. The API
 * gives a route a path but no named stops. Same algorithm as the native
 * `TrailStops`.
 */
export function trailStops(
  route: TrailRoute,
  places: readonly TrailPlace[],
): TrailStop[] {
  const first = route.path[0];
  const last = route.path[route.path.length - 1];
  if (!first || !last || route.path.length < 2) return [];
  const line = new TrailPath(route.path);
  const total = line.length;

  const near: Array<{ stop: TrailStop; offset: number }> = [];
  for (const place of places) {
    if (!STOP_KINDS.has(place.categoryId)) continue;
    const { along, offset } = line.project(place);
    if (
      offset > STOP_REACH ||
      along <= END_CLEARANCE ||
      along >= total - END_CLEARANCE
    ) {
      continue;
    }
    near.push({
      offset,
      stop: {
        id: `place-${place.id}`,
        kind: "place",
        name: place.name,
        lng: place.lng,
        lat: place.lat,
        along,
        placeId: place.id,
        icon: place.icon,
        color: place.color,
      },
    });
  }

  // Nearest to the path first, then each keeps its stretch of the walk.
  const kept: TrailStop[] = [];
  for (const candidate of [...near].sort((a, b) => a.offset - b.offset)) {
    const crowded = kept.some(
      (stop) => Math.abs(stop.along - candidate.stop.along) < STOP_SPACING,
    );
    if (!crowded) kept.push(candidate.stop);
  }

  const end = (kind: "start" | "end", at: LngLat, along: number) =>
    ({
      id: `${kind}-${route.id}`,
      kind,
      name: null,
      lng: at.lng,
      lat: at.lat,
      along,
      placeId: null,
      icon: null,
      color: null,
    }) satisfies TrailStop;

  // A place right at either end is that end: the trail starts at the shop.
  let start: TrailStop = end("start", first, 0);
  const atStart = kept.findIndex((stop) => stop.along < STOP_ENDS);
  if (atStart >= 0) {
    const [place] = kept.splice(atStart, 1);
    if (place) start = { ...start, name: place.name, placeId: place.placeId };
  }
  let finish: TrailStop = end("end", last, total);
  const atEnd = kept.findIndex((stop) => total - stop.along < STOP_ENDS);
  if (atEnd >= 0) {
    const [place] = kept.splice(atEnd, 1);
    if (place) finish = { ...finish, name: place.name, placeId: place.placeId };
  }

  return [start, ...kept.sort((a, b) => a.along - b.along), finish];
}

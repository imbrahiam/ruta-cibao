import Supercluster from "supercluster";
import { type MapPoint, project } from "./geometry";

/** What clustering needs of a place: where it is and whether it has a photo. */
export type Clusterable = {
  id: string;
  lng: number;
  lat: number;
  hasPicture: boolean;
};

/** A place on its own, or a group of nearby places drawn as one stack. */
export type MapCluster<T extends Clusterable> =
  | { kind: "place"; place: T }
  | {
      kind: "cluster";
      id: number;
      lng: number;
      lat: number;
      count: number;
      /** The zoom at which the stack comes apart. */
      expansionZoom: number;
      /** The two or three members whose photos make the stack, front first. */
      stack: T[];
      members: T[];
    };

/**
 * Points apart, at 256-point tiles, below which places merge: a 48 pt
 * thumbnail plus its ring and a little air.
 */
const RADIUS = 64;
/** Above this zoom, every place stands on its own. */
const MAX_ZOOM = 16;
const STACK = 3;
/** A stack's drawing reaches about this far from its point. */
const STACK_REACH = 40;
/** Finding yourself never comes in closer than this. */
const SPLIT_MAX_ZOOM = 17;

/**
 * The members a cluster shows as its stack: photos first, then by id, so
 * the stack is stable while panning and never fronts a missing photo when a
 * real one is there.
 */
export function stackMembers<T extends Clusterable>(
  members: readonly T[],
  max = STACK,
): T[] {
  return [...members]
    .sort(
      (a, b) =>
        Number(b.hasPicture) - Number(a.hasPicture) ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    )
    .slice(0, max);
}

/** An index of places to cluster; rebuild it only when the places change. */
export function clusterIndex<T extends Clusterable>(places: readonly T[]) {
  const index = new Supercluster<{ place: T }>({
    radius: RADIUS,
    extent: 256,
    maxZoom: MAX_ZOOM,
  });
  index.load(
    places.map((place) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [place.lng, place.lat] },
      properties: { place },
    })),
  );
  return index;
}

/**
 * The places and stacks to draw inside `bounds` (`[west, south, east,
 * north]`) at `zoom`. The place in `keep` (the selected one) is always
 * drawn on its own, out of any stack.
 */
export function clustersIn<T extends Clusterable>(
  index: Supercluster<{ place: T }>,
  bounds: readonly [number, number, number, number],
  zoom: number,
  keep: string | null,
): MapCluster<T>[] {
  const result: MapCluster<T>[] = [];
  let kept: T | null = null;
  for (const feature of index.getClusters([...bounds], zoom)) {
    const [lng = 0, lat = 0] = feature.geometry.coordinates;
    const properties = feature.properties;
    if (!("cluster" in properties) || !properties.cluster) {
      const place = (properties as { place: T }).place;
      result.push({ kind: "place", place });
      if (place.id === keep) kept = place;
      continue;
    }
    const all = index
      .getLeaves(properties.cluster_id, Infinity)
      .map((leaf) => leaf.properties.place);
    const members = keep ? all.filter((place) => place.id !== keep) : all;
    if (members.length < all.length)
      kept = all.find((p) => p.id === keep) ?? null;
    if (members.length === 1 && members[0]) {
      result.push({ kind: "place", place: members[0] });
      continue;
    }
    result.push({
      kind: "cluster",
      id: properties.cluster_id,
      lng,
      lat,
      count: members.length,
      expansionZoom: index.getClusterExpansionZoom(properties.cluster_id),
      stack: stackMembers(members),
      members,
    });
  }
  if (
    kept &&
    !result.some((item) => item.kind === "place" && item.place === kept)
  )
    result.push({ kind: "place", place: kept });
  return result;
}

/**
 * The zoom at which no stack covers `point` (the person's dot): from `zoom`
 * up to each covering stack's expansion zoom in turn, never past 17 and
 * never farther out than `zoom`.
 */
export function splitZoom<T extends Clusterable>(
  index: Supercluster<{ place: T }>,
  point: MapPoint,
  zoom: number,
  max = SPLIT_MAX_ZOOM,
): number {
  const at = project(point);
  let current = zoom;
  while (current < max) {
    const scale = 2 ** current;
    // A box at least as wide as the reach (a degree of latitude is never
    // shorter on the map than one of longitude); the test below is exact.
    const span = (STACK_REACH / scale / 256) * 360;
    const box: [number, number, number, number] = [
      point.lng - span,
      point.lat - span,
      point.lng + span,
      point.lat + span,
    ];
    let next = current;
    for (const feature of index.getClusters(box, current)) {
      const properties = feature.properties;
      if (!("cluster" in properties) || !properties.cluster) continue;
      const [lng = 0, lat = 0] = feature.geometry.coordinates;
      const stack = project({ lng, lat });
      const covers =
        Math.abs(stack.x - at.x) * scale <= STACK_REACH &&
        Math.abs(stack.y - at.y) * scale <= STACK_REACH;
      if (covers)
        next = Math.max(
          next,
          index.getClusterExpansionZoom(properties.cluster_id),
        );
    }
    if (next === current) break;
    current = next;
  }
  return Math.max(zoom, Math.min(current, max));
}

/** At and above this zoom a stack fans two or three of its photos. */
export const STACK_FAN_ZOOM = 13;
/** Below this zoom a stack is its count alone. */
export const STACK_COUNT_ZOOM = 11;

/**
 * How a stack is drawn at `zoom`: its photos fanned (13 and in), one card
 * with the count (11 to 13), or the count alone on a disc (below 11).
 */
export function stackForm(zoom: number): "fan" | "card" | "count" {
  if (!Number.isFinite(zoom) || zoom >= STACK_FAN_ZOOM) return "fan";
  return zoom >= STACK_COUNT_ZOOM ? "card" : "count";
}

/** The count disc's diameter: 36 for 2 to 9 places, 44 to 49, 52 beyond. */
export function countDiscSize(count: number): number {
  if (count >= 50) return 52;
  return count >= 10 ? 44 : 36;
}

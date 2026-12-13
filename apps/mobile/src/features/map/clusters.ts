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
  return separated(result, zoom, keep);
}

/** A single place's drawn frame: the 48 pt thumbnail and its 3 pt rim. */
const PLACE_FRAME = 54;
/** The same at province zoom, where the thumbnail rests at 40 pt. */
const PLACE_FRAME_COMPACT = 46;
/** A stack's drawn frame per form: three fanned cards, one card with its count. */
const STACK_FRAME = { fan: 64, card: 50 } as const;
/** Air kept between two drawn frames. */
const FRAME_GAP = 4;

/** How wide an item is drawn at `zoom`, in points. */
export function drawnSize<T extends Clusterable>(
  item: MapCluster<T>,
  zoom: number,
): number {
  const form = stackForm(zoom);
  if (item.kind === "place")
    return form === "fan" ? PLACE_FRAME : PLACE_FRAME_COMPACT;
  return form === "count" ? countDiscSize(item.count) : STACK_FRAME[form];
}

/**
 * Supercluster merges by distance between centres, and a stack's centre
 * drifts to its members' middle: two neighbouring stacks (or a stack and a
 * place) could still land closer than their drawings are wide, so pins and
 * counters sat on one another. Any stack whose frame would overlap a
 * neighbour's takes that neighbour in, until no two frames overlap. The
 * place in `keep` stays on its own, and two single places are left to the
 * spacing pass (they never come closer than the clustering radius).
 */
export function separated<T extends Clusterable>(
  items: readonly MapCluster<T>[],
  zoom: number,
  keep: string | null,
): MapCluster<T>[] {
  if (!Number.isFinite(zoom)) return [...items];
  // Supercluster works at whole zooms: so does the frame test, or a stack
  // would merge and split again within one zoom level.
  const level = Math.floor(zoom);
  const scale = 2 ** level;
  /** Each item is projected once, here and for each merge result. */
  const node = (item: MapCluster<T>) => {
    const at = project(pointOf(item));
    return {
      item,
      x: at.x * scale,
      y: at.y * scale,
      key: orderKey(item),
      fixed: item.kind === "place" && item.place.id === keep,
    };
  };
  const byKey = (a: { key: string }, b: { key: string }) =>
    a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
  const list = items.map(node).sort(byKey);
  for (;;) {
    let best: { i: number; j: number; gap: number } | null = null;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        if (!a || !b || a.fixed || b.fixed) continue;
        if (a.item.kind === "place" && b.item.kind === "place") continue;
        const reach =
          (drawnSize(a.item, level) + drawnSize(b.item, level)) / 2 + FRAME_GAP;
        const dx = Math.abs(a.x - b.x);
        const dy = Math.abs(a.y - b.y);
        if (dx >= reach || dy >= reach) continue;
        const gap = Math.hypot(dx, dy);
        if (!best || gap < best.gap) best = { i, j, gap };
      }
    }
    if (!best) break;
    const a = list[best.i];
    const b = list[best.j];
    if (!a || !b) break;
    list.splice(best.j, 1);
    list[best.i] = node(combine(a.item, b.item, level));
    list.sort(byKey);
  }
  return list.map((entry) => entry.item);
}

/** A stable sort key: the smallest place id the item holds. */
function orderKey<T extends Clusterable>(item: MapCluster<T>): string {
  if (item.kind === "place") return item.place.id;
  let first = "";
  for (const place of item.members)
    if (!first || place.id < first) first = place.id;
  return first;
}

function pointOf<T extends Clusterable>(item: MapCluster<T>): MapPoint {
  return item.kind === "place"
    ? { lng: item.place.lng, lat: item.place.lat }
    : { lng: item.lng, lat: item.lat };
}

/** One stack from two items, centred on all their members. */
function combine<T extends Clusterable>(
  a: MapCluster<T>,
  b: MapCluster<T>,
  zoom: number,
): MapCluster<T> {
  const membersOf = (item: MapCluster<T>) =>
    item.kind === "place" ? [item.place] : item.members;
  const members = [...membersOf(a), ...membersOf(b)];
  const lng = members.reduce((sum, place) => sum + place.lng, 0);
  const lat = members.reduce((sum, place) => sum + place.lat, 0);
  const expansion = (item: MapCluster<T>) =>
    item.kind === "place" ? Math.ceil(zoom) + 1 : item.expansionZoom;
  const larger =
    a.kind === "cluster" && (b.kind !== "cluster" || a.count >= b.count)
      ? a
      : b;
  return {
    kind: "cluster",
    id: larger.kind === "cluster" ? larger.id : -1,
    lng: lng / members.length,
    lat: lat / members.length,
    count: members.length,
    expansionZoom: Math.min(MAX_ZOOM + 1, Math.max(expansion(a), expansion(b))),
    stack: stackMembers(members),
    members,
  };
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

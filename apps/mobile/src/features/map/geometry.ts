import type { LatLng, Region } from "react-native-maps";

export function lineCoordinates(
  path: ReadonlyArray<{ lng: number; lat: number }>,
): LatLng[] {
  return path.map((point) => ({ longitude: point.lng, latitude: point.lat }));
}

/**
 * Web-mercator zoom shown by a region on a view `width` points wide: the world
 * is 256·2^z points around at zoom z.
 */
export function zoomForRegion(region: Region, width: number): number {
  const delta = Math.max(region.longitudeDelta, 1e-6);
  return Math.log2((360 * width) / (256 * delta));
}

/**
 * The region a `width`×`height` view shows at `zoom` around `center`: the
 * inverse of `zoomForRegion`. Both basemaps honour a region, where only
 * Google reads a camera's `zoom` (MapKit wants an altitude).
 */
export function regionAt(
  [longitude, latitude]: readonly [number, number],
  zoom: number,
  width: number,
  height: number,
): Region {
  const longitudeDelta = (360 * width) / (256 * 2 ** zoom);
  return {
    longitude,
    latitude,
    longitudeDelta,
    latitudeDelta:
      longitudeDelta * (height / width) * Math.cos((latitude * Math.PI) / 180),
  };
}

/** `[west, south, east, north]` of a region, for fetching nearby road notices. */
export function regionBounds(region: Region): [number, number, number, number] {
  return [
    region.longitude - region.longitudeDelta / 2,
    region.latitude - region.latitudeDelta / 2,
    region.longitude + region.longitudeDelta / 2,
    region.latitude + region.latitudeDelta / 2,
  ];
}

/*
 * Camera maths for revealing places in the part of the map nobody covers.
 * Screen values are points (dp on Android) measured from the map view's top
 * left; "world" values are web-mercator units of the zoom-0 world, 256 around.
 */

export type MapPoint = { lng: number; lat: number };
export type ScreenPoint = { x: number; y: number };
export type MapSize = { width: number; height: number };
/** A rectangle on the map view, in points from its top left. */
export type Band = { top: number; right: number; bottom: number; left: number };

/** Air between the band and what covers the map. */
const BAND_EDGE = 24;
/** A selected thumbnail stands about this high above its point. */
const STANDING = 64;
const BAND_SIDE = 48;
/** Choosing a place comes in to a few blocks around it... */
export const FOCUS_ZOOM = 16;
/** ...and a single place is never shown farther out or closer than this. */
export const FOCUS_MIN_ZOOM = 15.5;
export const FOCUS_MAX_ZOOM = 17;
/** Several places are never framed closer than a single one. */
const FIT_MAX_ZOOM = 17;
/** Within this many screens of the band a reveal glides; past it, it cuts. */
const NEAR_SCREENS = 1.5;

const WORLD = 256;

export function project({ lng, lat }: MapPoint): ScreenPoint {
  const sin = Math.min(
    Math.max(Math.sin((lat * Math.PI) / 180), -0.9999),
    0.9999,
  );
  return {
    x: ((lng + 180) / 360) * WORLD,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * WORLD,
  };
}

export function unproject({ x, y }: ScreenPoint): MapPoint {
  const n = Math.PI - (2 * Math.PI * y) / WORLD;
  return {
    lng: (x / WORLD) * 360 - 180,
    lat: (Math.atan(Math.sinh(n)) * 180) / Math.PI,
  };
}

/**
 * Where a revealed place may stand: below the search row (with room for the
 * thumbnail standing over its point), above what covers the bottom (the
 * sheet, or the tab bar), 48 in from the sides.
 */
export function revealBand(size: MapSize, top: number, cover: number): Band {
  const upper = Math.min(top + BAND_EDGE + STANDING, size.height);
  const lower = Math.max(size.height - cover - BAND_EDGE, upper + 1);
  const side = Math.min(BAND_SIDE, size.width / 4);
  return {
    top: upper,
    right: size.width - side,
    bottom: lower,
    left: side,
  };
}

export function bandCenter(band: Band): ScreenPoint {
  return {
    x: (band.left + band.right) / 2,
    y: (band.top + band.bottom) / 2,
  };
}

export function clampZoom(zoom: number, min: number, max: number): number {
  return Math.min(Math.max(zoom, min), Math.max(min, max));
}

export function insideBand({ x, y }: ScreenPoint, band: Band): boolean {
  return x >= band.left && x <= band.right && y >= band.top && y <= band.bottom;
}

/**
 * How far a point on screen is from the band: inside it, near (within one
 * and a half screens of its middle, a glide), or far (a cut).
 */
export function distanceClass(
  point: ScreenPoint | null,
  band: Band,
  size: MapSize,
): "inside" | "near" | "far" {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y))
    return "far";
  if (insideBand(point, band)) return "inside";
  const middle = bandCenter(band);
  const across = Math.abs(point.x - middle.x) / Math.max(size.width, 1);
  const down = Math.abs(point.y - middle.y) / Math.max(size.height, 1);
  return Math.max(across, down) <= NEAR_SCREENS ? "near" : "far";
}

export type RevealOptions = {
  zoom?: number;
  minZoom?: number;
  maxZoom?: number;
};

/** What a reveal frames: the middle of the points and the zoom to show them at. */
export type RevealTarget = {
  focus: MapPoint;
  zoom: number;
  /** One place (or several on one spot): the street-level rules apply. */
  single: boolean;
  /** The zooms a single place may keep instead of moving to `zoom`. */
  keep: { min: number; max: number };
};

/**
 * One place lands at street level (16, or `zoom`, within 15.5 to 17); several
 * are fitted into the band, no closer than `maxZoom` (17) and no farther than
 * `minZoom`. Never derived from the current zoom, so it cannot creep.
 */
export function revealTarget(
  points: readonly MapPoint[],
  band: Band,
  { zoom, minZoom, maxZoom }: RevealOptions = {},
): RevealTarget | null {
  if (points.length === 0) return null;
  let west = Infinity;
  let east = -Infinity;
  let north = Infinity;
  let south = -Infinity;
  for (const point of points) {
    const { x, y } = project(point);
    west = Math.min(west, x);
    east = Math.max(east, x);
    north = Math.min(north, y);
    south = Math.max(south, y);
  }
  const focus = unproject({ x: (west + east) / 2, y: (north + south) / 2 });
  const spanX = east - west;
  const spanY = south - north;
  if (spanX < 1e-9 && spanY < 1e-9) {
    const min = minZoom ?? FOCUS_MIN_ZOOM;
    const max = maxZoom ?? FOCUS_MAX_ZOOM;
    return {
      focus,
      zoom: clampZoom(zoom ?? FOCUS_ZOOM, min, max),
      single: true,
      keep: { min, max },
    };
  }
  const width = band.right - band.left;
  const height = band.bottom - band.top;
  const fit = Math.min(
    spanX > 0 ? Math.log2(width / spanX) : Infinity,
    spanY > 0 ? Math.log2(height / spanY) : Infinity,
  );
  const max = maxZoom ?? FIT_MAX_ZOOM;
  const min = minZoom ?? 0;
  const target = clampZoom(zoom ?? fit, min, max);
  return {
    focus,
    zoom: target,
    single: false,
    keep: { min: target, max: target },
  };
}

/** How the camera should move to reveal a target. */
export type RevealMove =
  | { kind: "none" }
  | { kind: "glide" | "cut"; zoom: number };

/**
 * Moves only when needed. A single place already in the band, at a zoom it
 * may keep, stays put; near, it glides at the same zoom; far (search, a link,
 * Descubrir), it cuts. A zoom out of the single-place range goes to the
 * target. Several places always move, gliding when near.
 */
export function revealMove(
  target: RevealTarget,
  onScreen: ScreenPoint | null,
  currentZoom: number,
  band: Band,
  size: MapSize,
): RevealMove {
  const distance = distanceClass(onScreen, band, size);
  const kind = distance === "far" ? "cut" : "glide";
  if (!target.single) return { kind, zoom: target.zoom };
  const keeps =
    Number.isFinite(currentZoom) &&
    currentZoom >= target.keep.min &&
    currentZoom <= target.keep.max;
  if (keeps && distance === "inside") return { kind: "none" };
  return { kind, zoom: keeps ? currentZoom : target.zoom };
}

/**
 * The north-west and south-east corners of a box with the band's shape,
 * centred on `focus`, that fills the band exactly at `zoom`. Fitting it into
 * the band (MapKit's `setVisibleMapRect:edgePadding:`) lands `focus` in the
 * band's middle at that zoom.
 */
export function boxForZoom(
  focus: MapPoint,
  zoom: number,
  band: Band,
): [MapPoint, MapPoint] {
  const middle = project(focus);
  const scale = 2 ** zoom;
  const halfX = (band.right - band.left) / 2 / scale;
  const halfY = (band.bottom - band.top) / 2 / scale;
  return [
    unproject({ x: middle.x - halfX, y: middle.y - halfY }),
    unproject({ x: middle.x + halfX, y: middle.y + halfY }),
  ];
}

/** The padding that leaves exactly the band uncovered. */
export function bandPadding(band: Band, size: MapSize): Band {
  return {
    top: band.top,
    right: size.width - band.right,
    bottom: size.height - band.bottom,
    left: band.left,
  };
}

/**
 * The camera target that puts `focus` in the band's middle at `zoom` on a
 * basemap that centres its target in the padded view (Google, with
 * `mapPadding`), north up.
 */
export function cameraCenter(
  focus: MapPoint,
  zoom: number,
  band: Band,
  size: MapSize,
  padding: Band,
): MapPoint {
  const middle = bandCenter(band);
  const targetX =
    padding.left + (size.width - padding.left - padding.right) / 2;
  const targetY =
    padding.top + (size.height - padding.top - padding.bottom) / 2;
  const scale = 2 ** zoom;
  const world = project(focus);
  return unproject({
    x: world.x + (targetX - middle.x) / scale,
    y: world.y + (targetY - middle.y) / scale,
  });
}

/** Where `point` falls on a north-up view showing `center` at `zoom`. */
export function screenPoint(
  point: MapPoint,
  center: MapPoint,
  zoom: number,
  size: MapSize,
): ScreenPoint {
  const scale = 2 ** zoom;
  const a = project(point);
  const b = project(center);
  return {
    x: size.width / 2 + (a.x - b.x) * scale,
    y: size.height / 2 + (a.y - b.y) * scale,
  };
}

/** The `count` places nearest to `center`, nearest first. */
export function nearest<T extends MapPoint>(
  places: readonly T[],
  center: MapPoint,
  count: number,
): T[] {
  const scale = Math.cos((center.lat * Math.PI) / 180);
  const away = (place: T) =>
    ((place.lng - center.lng) * scale) ** 2 + (place.lat - center.lat) ** 2;
  return [...places].sort((a, b) => away(a) - away(b)).slice(0, count);
}

import type MapView from "react-native-maps";
import type { Camera, LatLng, Region } from "react-native-maps";
import { usesGoogleMaps } from "./basemap";
import {
  altitudeFor,
  anchoredCenter,
  bandCenter,
  insetBand,
  type MapPoint,
  type MapSize,
  measuredZoom,
  regionFromBounds,
  revealTarget,
  type ScreenPoint,
  sameRegion,
} from "./geometry";

/*
 * One camera helper for every map in the app. Each move is aimed with the
 * anchor the map reports (where it draws its camera centre), so whatever a
 * basemap does with padding, margins and the safe area is already in it.
 * The pure maths lives in `geometry.ts`.
 */

/** Development only: draw the marker ground cross and log camera checks. */
export const MAP_DEBUG = __DEV__ && process.env.EXPO_PUBLIC_MAP_DEBUG === "1";

/** Google animates a move for this long; MapKit uses its own glide. */
export const CAMERA_MS = 450;
/**
 * A move with no "region finished" this long after it should have ended
 * (Google's duration; MapKit's own glide is often longer) reads the region.
 */
const SYNC_MS = 700;
const SYNC_AFTER_END_MS = 250;
/** The region is read again this often until two reads agree: the camera stopped. */
const SYNC_POLL_MS = 120;
/** A camera still moving after this long is published as it is. */
const SYNC_GIVE_UP_MS = 3000;

const latLng = ({ lng, lat }: MapPoint): LatLng => ({
  latitude: lat,
  longitude: lng,
});
const mapPoint = ({ latitude, longitude }: LatLng): MapPoint => ({
  lng: longitude,
  lat: latitude,
});

/** The camera now, where it is drawn, and the zoom it shows. */
async function measure(
  map: MapView,
): Promise<{ camera: Camera; anchor: ScreenPoint; zoom: number } | null> {
  const camera = await map.getCamera();
  const anchor = await map.pointForCoordinate(camera.center);
  if (camera.zoom !== undefined) return { camera, anchor, zoom: camera.zoom };
  // MapKit reports an altitude, not a zoom: measure it on screen, a quarter
  // of the view's width to the east.
  const { northEast, southWest } = await map.getMapBoundaries();
  const aside = {
    latitude: camera.center.latitude,
    longitude:
      camera.center.longitude +
      Math.abs(northEast.longitude - southWest.longitude) / 4,
  };
  const beside = await map.pointForCoordinate(aside);
  const zoom = measuredZoom(
    mapPoint(camera.center),
    mapPoint(aside),
    anchor,
    beside,
  );
  return zoom === null ? null : { camera, anchor, zoom };
}

/** Where the map draws its camera centre right now. */
export async function measureAnchor(map: MapView): Promise<ScreenPoint | null> {
  try {
    const camera = await map.getCamera();
    return await map.pointForCoordinate(camera.center);
  } catch {
    return null;
  }
}

/**
 * One camera move for both basemaps: `focus` drawn at `target` at `zoom`
 * (null keeps the zoom shown), north up. `current` says whether this move is
 * still wanted once the map has been measured. Resolves whether it moved.
 */
export async function moveCamera(
  map: MapView,
  {
    focus,
    zoom,
    target,
    animated,
    duration = CAMERA_MS,
    current,
  }: {
    focus: MapPoint;
    zoom: number | null;
    target: ScreenPoint;
    animated: boolean;
    duration?: number;
    current?: () => boolean;
  },
): Promise<boolean> {
  const measured = await measure(map).catch(() => null);
  if (!measured || (current && !current())) return false;
  const to = zoom ?? measured.zoom;
  const center = latLng(anchoredCenter(focus, to, measured.anchor, target));
  const { altitude } = measured.camera;
  const camera: Partial<Camera> = usesGoogleMaps()
    ? { center, zoom: to, heading: 0, pitch: 0 }
    : {
        center,
        heading: 0,
        pitch: 0,
        ...(altitude === undefined
          ? {}
          : { altitude: altitudeFor(altitude, measured.zoom, to) }),
      };
  if (animated) map.animateCamera(camera, { duration });
  else map.setCamera(camera);
  return true;
}

/**
 * MapKit can swallow the "region finished" event of an animated move, which
 * leaves a screen drawing the place it left. Call `arrived` from the map's
 * region event; if none came by the move's end, the region is read from the
 * map until two reads a moment apart agree, and published as if the event
 * had come. A glide longer than asked (MapKit ignores the duration) is never
 * published mid-flight.
 */
export function afterMove(
  map: MapView,
  publish: (region: Region) => void,
  { duration = CAMERA_MS }: { duration?: number } = {},
): { arrived: () => void; cancel: () => void } {
  let done = false;
  let last: Region | null = null;
  const started = Date.now();
  const read = () => {
    void map
      .getMapBoundaries()
      .then(({ northEast, southWest }) => {
        if (done) return;
        const region = regionFromBounds(northEast, southWest);
        const stopped = last !== null && sameRegion(last, region);
        if (stopped || Date.now() - started > SYNC_GIVE_UP_MS) {
          done = true;
          publish(region);
          return;
        }
        last = region;
        timer = setTimeout(read, SYNC_POLL_MS);
      })
      .catch(() => undefined);
  };
  let timer = setTimeout(read, Math.max(SYNC_MS, duration + SYNC_AFTER_END_MS));
  const stop = () => {
    done = true;
    clearTimeout(timer);
  };
  return { arrived: stop, cancel: stop };
}

/**
 * Frames a path in a map of `size`, keeping `edges` points clear on each
 * side (a header row on top, air on the others): the same band maths as the
 * main map, aimed with the measured anchor, at once.
 */
export async function fitPath(
  map: MapView,
  {
    path,
    size,
    edges,
    maxZoom,
  }: {
    path: readonly MapPoint[];
    size: MapSize;
    edges: { top: number; right: number; bottom: number; left: number };
    maxZoom?: number;
  },
): Promise<void> {
  const band = insetBand(size, edges);
  const target = revealTarget(path, band, { maxZoom, kind: "route" });
  if (!target) return;
  await moveCamera(map, {
    focus: target.focus,
    zoom: target.zoom,
    target: bandCenter(band),
    animated: false,
  });
}

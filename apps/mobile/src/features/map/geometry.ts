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

/** What thinning needs of a place: where it is and whether it has a picture. */
export type Thinnable = {
  id: string;
  lng: number;
  lat: number;
  hasPicture: boolean;
};

/**
 * At most one place per grid cell, so the map starts with a few well-spaced
 * pins and fills in as you zoom (cells shrink). The keeper is stable across
 * zooms: places with a picture first, then by id, so a pin never swaps for
 * its neighbour while panning. `keep` (the selected place) always survives.
 * Port of the shared `Clustering.declutter`.
 */
export function declutter<T extends Thinnable>(
  places: readonly T[],
  cellLat: number,
  cellLng: number,
  keep: string | null,
): T[] {
  if (cellLat <= 0 || cellLng <= 0) return [...places];
  const cells = new Map<string, T>();
  for (const place of places) {
    const key = `${Math.floor(place.lat / cellLat)}:${Math.floor(place.lng / cellLng)}`;
    const held = cells.get(key);
    if (!held || held.id === keep) {
      if (!held) cells.set(key, place);
      continue;
    }
    const better =
      place.id === keep ||
      (place.hasPicture && !held.hasPicture) ||
      (place.hasPicture === held.hasPicture && place.id < held.id);
    if (better) cells.set(key, place);
  }
  return [...cells.values()];
}

/**
 * The grid leaves neighbours that straddle a cell edge almost touching, so a
 * second pass keeps a pin's footprint (about 40 × 48 points) free around each
 * pin and around the fixed points given (road notices, which always win).
 * `perPoint` is degrees of latitude per screen point.
 */
export function spaced<T extends Thinnable>(
  places: readonly T[],
  fixed: ReadonlyArray<{ lng: number; lat: number }>,
  perPoint: number,
  keep: string | null,
): T[] {
  if (perPoint <= 0) return [...places];
  const ordered = [...places].sort(
    (a, b) => (a.id === keep ? 0 : 1) - (b.id === keep ? 0 : 1),
  );
  const taken = [...fixed];
  const kept: T[] = [];
  for (const place of ordered) {
    const scale = Math.cos((place.lat * Math.PI) / 180);
    const clear =
      place.id === keep ||
      taken.every((other) => {
        const dx = ((place.lng - other.lng) * scale) / perPoint / 40;
        const dy = (place.lat - other.lat) / perPoint / 48;
        return dx * dx + dy * dy >= 1;
      });
    if (clear) {
      kept.push(place);
      taken.push(place);
    }
  }
  return kept;
}

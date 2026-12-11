/** What spacing needs of a place: where it is. */
type Thinnable = {
  id: string;
  lng: number;
  lat: number;
  hasPicture: boolean;
};

/**
 * Keeps a place's footprint (about 40 × 48 points) free around each single
 * place and around the fixed points given (road notices, which always win).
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

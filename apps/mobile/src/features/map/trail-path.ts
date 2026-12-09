/** A position on the map, as the API sends paths. */
export type LngLat = { lng: number; lat: number };

const EARTH_RADIUS = 6_371_008.8;
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** Great-circle metres between two positions. */
export function metres(a: LngLat, b: LngLat): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.lat)) *
      Math.cos(toRadians(b.lat)) *
      Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * A path as segments, for distances along it, the nearest point to a
 * position, and the shapes the map draws on a road (barrier bars, a wave).
 * Port of the native `TrailPath`.
 */
export class TrailPath {
  readonly points: readonly LngLat[];
  /** Cumulative metres at each point. */
  readonly cumulative: readonly number[];

  constructor(points: readonly LngLat[]) {
    this.points = points;
    const sums = [0];
    for (let index = 1; index < points.length; index++) {
      const previous = points[index - 1];
      const point = points[index];
      sums.push(
        (sums[index - 1] ?? 0) +
          (previous && point ? metres(previous, point) : 0),
      );
    }
    this.cumulative = sums;
  }

  get length(): number {
    return this.cumulative[this.cumulative.length - 1] ?? 0;
  }

  /** Where `point` falls on the path: metres from the start, and metres off it. */
  project(point: LngLat): { along: number; offset: number } {
    const first = this.points[0];
    if (this.points.length < 2 || !first) {
      return { along: 0, offset: first ? metres(first, point) : Infinity };
    }
    let best = { along: 0, offset: Infinity };
    // Flat-earth projection is plenty over a few kilometres.
    const scale = Math.cos(toRadians(point.lat)) * 111_320;
    for (let index = 0; index < this.points.length - 1; index++) {
      const a = this.points[index];
      const b = this.points[index + 1];
      if (!a || !b) continue;
      const ax = (a.lng - point.lng) * scale;
      const ay = (a.lat - point.lat) * 110_540;
      const bx = (b.lng - point.lng) * scale;
      const by = (b.lat - point.lat) * 110_540;
      const dx = bx - ax;
      const dy = by - ay;
      const lengthSquared = dx * dx + dy * dy;
      const t =
        lengthSquared > 0
          ? Math.min(Math.max(-(ax * dx + ay * dy) / lengthSquared, 0), 1)
          : 0;
      const px = ax + t * dx;
      const py = ay + t * dy;
      const offset = Math.sqrt(px * px + py * py);
      if (offset < best.offset) {
        const from = this.cumulative[index] ?? 0;
        const to = this.cumulative[index + 1] ?? from;
        best = { along: from + t * (to - from), offset };
      }
    }
    return best;
  }

  /** The position `distance` metres along the path. */
  pointAt(distance: number): LngLat {
    let index = -1;
    for (let at = this.cumulative.length - 1; at >= 0; at--) {
      if ((this.cumulative[at] ?? 0) <= distance) {
        index = at;
        break;
      }
    }
    const last = this.points[this.points.length - 1] ?? { lng: 0, lat: 0 };
    if (index < 0 || index >= this.points.length - 1) return last;
    const a = this.points[index];
    const b = this.points[index + 1];
    if (!a || !b) return last;
    const from = this.cumulative[index] ?? 0;
    const span = (this.cumulative[index + 1] ?? from) - from;
    const t = span > 0 ? (distance - from) / span : 0;
    return {
      lng: a.lng + (b.lng - a.lng) * t,
      lat: a.lat + (b.lat - a.lat) * t,
    };
  }

  /** The part of the path between two distances along it. */
  slice(from: number, to: number): LngLat[] {
    const piece = [this.pointAt(from)];
    this.points.forEach((point, index) => {
      const at = this.cumulative[index] ?? 0;
      if (at > from && at < to) piece.push(point);
    });
    piece.push(this.pointAt(to));
    return piece;
  }

  /**
   * The path cut into pieces of `every` metres; every other piece, starting
   * with the first. A closure's red bars are these, drawn solid, so they keep
   * their size when the map tilts.
   */
  alternate(every: number): LngLat[][] {
    if (this.points.length < 2 || every <= 0) return [];
    const pieces: LngLat[][] = [];
    for (let from = 0; from < this.length; from += every * 2) {
      pieces.push(this.slice(from, Math.min(from + every, this.length)));
    }
    return pieces;
  }

  /**
   * The path as a wave riding along it: offset to either side by `amplitude`
   * metres, one full swing every `wavelength` metres. Water on a street.
   */
  wave(amplitude: number, wavelength: number): LngLat[] {
    if (this.points.length < 2 || wavelength <= 0 || this.length <= 0) {
      return [...this.points];
    }
    const step = wavelength / 12;
    const out: LngLat[] = [];
    for (let along = 0; along <= this.length; along += step) {
      const here = this.pointAt(along);
      const ahead = this.pointAt(Math.min(along + step, this.length));
      const behind = this.pointAt(Math.max(along - step, 0));
      // The direction of travel in metres, turned a quarter to find "sideways".
      const metresPerLng = 111_320 * Math.cos(toRadians(here.lat));
      const dx = (ahead.lng - behind.lng) * metresPerLng;
      const dy = (ahead.lat - behind.lat) * 111_320;
      const norm = Math.max(Math.hypot(dx, dy), 0.0001);
      const side = amplitude * Math.sin((along / wavelength) * 2 * Math.PI);
      out.push({
        lat: here.lat + ((dx / norm) * side) / 111_320,
        lng: here.lng - ((dy / norm) * side) / metresPerLng,
      });
    }
    return out;
  }
}

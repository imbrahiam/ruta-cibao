export type Point = { x: number; y: number };
export type Frame = { x: number; y: number; width: number; height: number };

/**
 * A route's path (longitude as x, latitude as y) scaled to fill the frame,
 * keeping its proportions. A long path is thinned first; at card size a few
 * dozen points draw the same line.
 */
export function fitPath(points: readonly Point[], frame: Frame): Point[] {
  if (points.length < 2) return [];
  const step = Math.max(1, Math.floor(points.length / 160));
  const thin: Point[] = [];
  for (let index = 0; index < points.length; index += step) {
    const point = points[index];
    if (point) thin.push(point);
  }
  const last = points[points.length - 1];
  const tail = thin[thin.length - 1];
  if (last && tail && (tail.x !== last.x || tail.y !== last.y)) {
    thin.push(last);
  }

  const xs = thin.map((point) => point.x);
  const ys = thin.map((point) => point.y);
  const west = Math.min(...xs);
  const east = Math.max(...xs);
  const south = Math.min(...ys);
  const north = Math.max(...ys);
  // A degree of longitude is shorter than one of latitude away from the equator.
  const squash = Math.cos((((south + north) / 2) * Math.PI) / 180);
  const width = Math.max((east - west) * squash, 1e-9);
  const height = Math.max(north - south, 1e-9);
  const scale = Math.min(frame.width / width, frame.height / height);
  const left = frame.x + frame.width / 2 - (width * scale) / 2;
  const top = frame.y + frame.height / 2 - (height * scale) / 2;
  return thin.map((point) => ({
    x: left + (point.x - west) * squash * scale,
    y: top + (north - point.y) * scale,
  }));
}

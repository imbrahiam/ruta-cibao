/**
 * The pinned copy of the province's roads, so an import does not depend on
 * Overpass being up. Gzipped JSON: each way is
 * `[osmId, name, highway, [lng, lat, lng, lat, ...]]`, coordinates rounded to
 * six decimals (about 10 cm).
 */
import { z } from "zod";

const way = z.tuple([
  z.number().int().positive(),
  z.string().nullable(),
  z.string().min(1),
  z
    .array(z.number())
    .min(4)
    .refine((flat) => flat.length % 2 === 0, "odd number of coordinates"),
]);

const snapshotSchema = z.object({
  source: z.literal("OpenStreetMap"),
  license: z.literal("ODbL-1.0"),
  attribution: z.string(),
  retrievedAt: z.iso.datetime(),
  query: z.string(),
  ways: z.array(way).min(1),
});

export type RoadsSnapshot = z.infer<typeof snapshotSchema>;

export type OverpassWay = {
  id: number;
  tags?: Record<string, string>;
  geometry?: { lat: number; lon: number }[];
};

export type Road = {
  id: string;
  name: string | null;
  kind: string;
  path: { x: number; y: number }[];
};

const round = (value: number) => Math.round(value * 1e6) / 1e6;

/** Overpass ways in the compact shape; a way without a line is dropped. */
export function compactWays(ways: OverpassWay[]): RoadsSnapshot["ways"] {
  return ways
    .filter((item) => (item.geometry?.length ?? 0) >= 2)
    .sort((a, b) => a.id - b.id)
    .map((item) => [
      item.id,
      item.tags?.name ?? null,
      item.tags?.highway ?? "unclassified",
      (item.geometry ?? []).flatMap((node) => [
        round(node.lon),
        round(node.lat),
      ]),
    ]);
}

export function encodeRoadsSnapshot(snapshot: RoadsSnapshot): Uint8Array {
  return Bun.gzipSync(JSON.stringify(snapshotSchema.parse(snapshot)));
}

export function decodeRoadsSnapshot(
  bytes: Uint8Array<ArrayBuffer>,
): RoadsSnapshot {
  const text = new TextDecoder().decode(Bun.gunzipSync(bytes));
  return snapshotSchema.parse(JSON.parse(text));
}

/** The rows the `roads` table takes. */
export function roadRows(snapshot: RoadsSnapshot): Road[] {
  return snapshot.ways.map(([id, name, kind, flat]) => {
    const path: Road["path"] = [];
    for (let index = 0; index < flat.length; index += 2) {
      const x = flat[index];
      const y = flat[index + 1];
      if (x === undefined || y === undefined)
        throw new Error("Incomplete road point");
      path.push({ x, y });
    }
    return { id: String(id), name, kind, path };
  });
}

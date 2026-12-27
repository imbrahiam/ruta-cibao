/**
 * Reports published places that look like one place listed twice: the same
 * category within 600 m, with equal or contained slugified names (accents and
 * case folded). A slug ending in `-o<id>` marks an Overture import.
 *
 * Report only: it writes nothing.
 *
 *   bun --env-file=.env run scripts/db/audit-duplicate-places.ts
 */
import { sql } from "drizzle-orm";
import { db, pool } from "@/db";
import { haversineMeters, slugify } from "./place-matching";

type Row = {
  id: string;
  name: string;
  slug: string;
  categoryId: string;
  x: number;
  y: number;
};

const RADIUS_METERS = 600;

/** Equal, or one name wholly inside the other. */
export function namesOverlap(a: string, b: string): boolean {
  const left = slugify(a);
  const right = slugify(b);
  if (!left || !right) return false;
  return left === right || left.includes(right) || right.includes(left);
}

const isOverture = (slug: string) => /-o[0-9a-f]{8}$/.test(slug);

async function main() {
  const rows = (
    await db.execute<Row>(
      sql`select id, name, slug, category_id as "categoryId", ST_X(location) as x, ST_Y(location) as y from places where status = 'published' order by category_id, name`,
    )
  ).rows;

  let pairs = 0;
  for (let i = 0; i < rows.length; i++) {
    for (let j = i + 1; j < rows.length; j++) {
      const a = rows[i];
      const b = rows[j];
      if (!a || !b || a.categoryId !== b.categoryId) continue;
      const meters = haversineMeters(a.x, a.y, b.x, b.y);
      if (meters > RADIUS_METERS || !namesOverlap(a.name, b.name)) continue;
      pairs++;
      const tag = (row: Row) => (isOverture(row.slug) ? " [overture]" : "");
      console.log(
        `${a.categoryId}  ${Math.round(meters)} m\n  ${a.id}  ${a.name}  (${a.slug})${tag(a)}\n  ${b.id}  ${b.name}  (${b.slug})${tag(b)}`,
      );
    }
  }
  console.log(`${pairs} possible duplicate pairs among ${rows.length} places`);
}

if (import.meta.main) {
  main()
    .catch((error) => {
      console.error("Duplicate audit failed:", error);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}

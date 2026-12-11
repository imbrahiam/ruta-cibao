import { eq, sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { connection } from "next/server";
import { db } from "@/db";
import { categories, places, roads } from "@/db/schema";
import { placeThumbnail, thumbnailSelection } from "@/modules/places/thumbnail";

/**
 * Every published place, as GeoJSON.
 *
 * Leaflet reads GeoJSON natively, and at this scale that is the right trade: a
 * province with a few hundred points is a single small response, cached and
 * tagged, rather than a pyramid of vector tiles. The tile endpoint still exists
 * and is still the answer if this ever outgrows one payload.
 */
export const PLACES_GEOJSON_TAG = "places-geojson";

/** How far a named road may be from a place and still be its street. */
const STREET_RADIUS_METRES = 150;

/**
 * Where a place is, in a word a neighbour would use: its own address, or the
 * nearest named road. Search shows it under look-alike names ("Farmacia
 * Monción" twice), so two rows that read the same can be told apart.
 */
const street = sql<string | null>`coalesce(
  nullif(trim(${places.address}), ''),
  (select ${roads.name} from ${roads}
    where ${roads.name} is not null
      and ST_DWithin(${roads.path}::geography, ${places.location}::geography, ${STREET_RADIUS_METRES})
    order by ${roads.path} <-> ${places.location}
    limit 1)
)`;

async function collection() {
  "use cache";
  cacheTag(PLACES_GEOJSON_TAG);
  cacheLife("hours");

  const rows = await db
    .select({
      id: places.id,
      slug: places.slug,
      name: places.name,
      location: places.location,
      categoryId: places.categoryId,
      municipalityId: places.municipalityId,
      color: categories.color,
      icon: categories.icon,
      categoryName: categories.name,
      street,
      ...thumbnailSelection,
    })
    .from(places)
    .innerJoin(categories, eq(categories.id, places.categoryId))
    .where(eq(places.status, "published"));

  return {
    type: "FeatureCollection" as const,
    features: await Promise.all(
      rows.map(async (row) => {
        const thumbnail = await placeThumbnail(row);
        return {
          type: "Feature" as const,
          id: row.id,
          geometry: {
            type: "Point" as const,
            coordinates: [row.location.x, row.location.y],
          },
          properties: {
            id: row.id,
            slug: row.slug,
            name: row.name,
            category: row.categoryId,
            categoryName: row.categoryName,
            municipality: row.municipalityId,
            color: row.color,
            icon: row.icon,
            street: row.street,
            thumb: thumbnail.thumbnailUrl,
            thumbnailUrl: thumbnail.thumbnailUrl,
            thumbnailSource: thumbnail.thumbnailSource,
          },
        };
      }),
    ),
  };
}

export async function GET() {
  // Keep database access out of the build while retaining the tagged cache.
  await connection();
  return Response.json(await collection(), {
    headers: {
      "cache-control":
        "public, max-age=60, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}

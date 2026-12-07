import { eq } from "drizzle-orm";
import { db } from "@/db";
import { categories, places } from "@/db/schema";
import { placeThumbnail, thumbnailSelection } from "./thumbnail";

/**
 * Cache tags of the two published-place map layers. Publishing or moderating a
 * place revalidates both, so an approved place appears without a timer.
 */
export const PLACES_GEOJSON_TAG = "places-geojson";
export const PLACES_TILES_TAG = "places-tiles";

/** Every published place, as a GeoJSON FeatureCollection. */
export async function publishedPlacesGeoJson() {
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
            thumb: thumbnail.thumbnailUrl,
            thumbnailUrl: thumbnail.thumbnailUrl,
            thumbnailSource: thumbnail.thumbnailSource,
          },
        };
      }),
    ),
  };
}

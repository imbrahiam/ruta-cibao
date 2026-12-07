import { cacheLife, cacheTag } from "next/cache";
import { connection } from "next/server";
import {
  PLACES_GEOJSON_TAG,
  publishedPlacesGeoJson,
} from "@/modules/places/map-layer";

/**
 * Every published place, as GeoJSON.
 *
 * Leaflet reads GeoJSON natively, and at this scale that is the right trade: a
 * province with a few hundred points is a single small response, cached and
 * tagged, rather than a pyramid of vector tiles. The tile endpoint still exists
 * and is still the answer if this ever outgrows one payload.
 */
async function collection() {
  "use cache";
  cacheTag(PLACES_GEOJSON_TAG);
  cacheLife("hours");

  return publishedPlacesGeoJson();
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

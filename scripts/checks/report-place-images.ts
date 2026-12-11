import { z } from "zod";

/**
 * Lists published places that have no image of any kind. A warning for the
 * content team, never a failure: the exit code stays 0.
 *
 * Usage: bun run report:place-images [origin]
 */
const collectionSchema = z.object({
  features: z.array(
    z.object({
      properties: z.object({
        slug: z.string(),
        name: z.string(),
        categoryName: z.string(),
        municipality: z.string(),
        thumbnailUrl: z.string().nullable().optional(),
      }),
    }),
  ),
});

async function main() {
  const origin = new URL(process.argv[2] ?? "http://localhost:3000");
  if (!["http:", "https:"].includes(origin.protocol)) {
    throw new Error("The server origin must use HTTP or HTTPS.");
  }
  const response = await fetch(new URL("/api/places/geojson", origin), {
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error("The published place collection failed.");
  const { features } = collectionSchema.parse(await response.json());
  const missing = features
    .map(({ properties }) => properties)
    .filter(({ thumbnailUrl }) => !thumbnailUrl);

  if (missing.length === 0) {
    console.log(`All ${features.length} published places have an image.`);
    return;
  }
  console.warn(
    `WARNING: ${missing.length} of ${features.length} published places have no image.`,
  );
  for (const place of missing) {
    console.warn(
      `  ${place.slug} | ${place.name} | ${place.municipality} | ${place.categoryName}`,
    );
  }
}

await main();

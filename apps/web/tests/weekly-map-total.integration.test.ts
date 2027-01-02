import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { categories, municipalities, places } from "@/db/schema";
import { computeMetrics } from "@/modules/reports/weekly";

describe.skipIf(process.env.RUN_DB_TESTS !== "1")("weekly map total", () => {
  const town = `weekly-total-test-${crypto.randomUUID()}`;
  const weekEnd = new Date("2026-12-07T04:00:00.000Z");
  const nextWeekEnd = new Date("2026-12-14T04:00:00.000Z");
  const before = new Date("2026-12-02T12:00:00.000Z");
  const after = new Date("2026-12-09T12:00:00.000Z");

  async function addPlace(
    row: Pick<
      typeof places.$inferInsert,
      "status" | "createdAt" | "publishedAt"
    >,
  ) {
    const id = crypto.randomUUID();
    await db.insert(places).values({
      id,
      slug: `${town}-${id}`,
      name: "Test place",
      categoryId: town,
      municipalityId: town,
      location: { x: -71.3, y: 19.45 },
      ...row,
    });
  }

  beforeAll(async () => {
    await db.insert(municipalities).values({ id: town, name: town });
    await db.insert(categories).values({ id: town, kind: "place", name: town });
    // Imported with the catalogue, so it was never submitted or approved.
    await addPlace({ status: "published", createdAt: before });
    await addPlace({
      status: "published",
      createdAt: before,
      publishedAt: before,
    });
    // Sent in during the week, approved after it ended.
    await addPlace({
      status: "published",
      createdAt: before,
      publishedAt: after,
    });
    await addPlace({
      status: "published",
      createdAt: before,
      publishedAt: weekEnd,
    });
    await addPlace({ status: "pending", createdAt: before });
  });

  afterAll(async () => {
    await db.delete(places).where(eq(places.municipalityId, town));
    await db.delete(categories).where(eq(categories.id, town));
    await db.delete(municipalities).where(eq(municipalities.id, town));
  });

  async function totalAt(end: Date) {
    const start = new Date(end.getTime() - 7 * 24 * 60 * 60 * 1000);
    return (await computeMetrics(town, start, end)).places.total;
  }

  test("the total is the places on the map when the week ended", async () => {
    expect(await totalAt(weekEnd)).toBe(2);
  });

  test("a place approved after the week counts in the next one", async () => {
    expect(await totalAt(nextWeekEnd)).toBe(4);
  });
});

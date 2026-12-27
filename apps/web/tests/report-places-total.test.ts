import { expect, test } from "bun:test";
import { PgDialect } from "drizzle-orm/pg-core";
import { onMapBy } from "@/modules/reports/weekly";

/**
 * "Total en el mapa" is the map as it stood when the week ended. A place goes
 * on the map when it is published, so the week's end is compared with the
 * publication, not with when the row was written: counting by `created_at`
 * put a submission approved after the week into that week's total.
 */
const end = new Date("2026-12-07T04:00:00.000Z");
const query = new PgDialect({ casing: "snake_case" }).sqlToQuery(onMapBy(end));

test("only published places count", () => {
  expect(query.sql).toContain(`"places"."status" = 'published'`);
});

test("an imported place (no publication date) counts from its creation", () => {
  // The catalogue is imported, never submitted, so `published_at` is null for
  // it. It must stay in the map's total through the fallback, not drop to 0.
  expect(query.sql).toContain(`coalesce("places"."published_at"`);
  expect(query.sql).not.toContain(`"places"."published_at" <`);
});

test("the total is the map's state, never read from the audit trail", () => {
  // "Lugares" figures are events (audit rows); the total is a state. A week
  // with no desk decisions must still show the places that were on the map.
  expect(query.sql).not.toContain("audit_events");
});

test("each week's end is its own bound", () => {
  const later = new Date("2026-12-14T04:00:00.000Z");
  const next = new PgDialect({ casing: "snake_case" }).sqlToQuery(
    onMapBy(later),
  );
  expect(next.params).toEqual([later]);
});

test("a place counts from its publication, the row's creation only as a fallback", () => {
  expect(query.sql).toContain(
    `coalesce("places"."published_at", "places"."created_at") < $1`,
  );
  expect(query.params).toEqual([end]);
});

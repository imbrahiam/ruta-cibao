/**
 * Loads local businesses and services from Overture Maps into the map.
 *
 * OpenStreetMap knows about 130 named places in the province. Overture's places
 * theme adds the shops, eateries, clinics and churches that only exist as a
 * business page, which is most of the local economy.
 *
 * Provenance:
 * Overture Maps Foundation, places theme, CDLA-Permissive-2.0. The release is
 * recorded in the snapshot.
 *
 * Deterministic offline import:
 * Reads the committed `scripts/db/sources/content/santiago-rodriguez-overture-places.json`.
 * Ids are UUID v5 of `overture:<id>`, so a second run updates the same rows.
 * Never touches a place a person submitted (`createdByUserId IS NULL` only), and
 * removes a row it imported earlier once the snapshot no longer lists it.
 *
 *   bun --env-file=.env run scripts/db/import-overture-places.ts
 *
 * How to refresh the snapshot:
 * 1. Export the province's bounding box from a release with DuckDB (httpfs and
 *    spatial extensions), as a JSON array:
 *
 *      COPY (
 *        SELECT id, names, basic_category, confidence, phones, addresses, sources,
 *               operating_status, ST_X(geometry) AS lng, ST_Y(geometry) AS lat
 *        FROM read_parquet('s3://overturemaps-us-west-2/release/<release>/theme=places/type=place/*')
 *        WHERE bbox.xmin BETWEEN -71.5197 AND -71.0720
 *          AND bbox.ymin BETWEEN 19.1684 AND 19.5699
 *      ) TO 'overture-raw.json' (FORMAT json, ARRAY true);
 *
 * 2. Rebuild the snapshot against a database that already has the boundaries
 *    and the OpenStreetMap places, then import it:
 *
 *      bun --env-file=.env run scripts/db/import-overture-places.ts \
 *        --raw overture-raw.json --release <release>
 *
 * 3. Read the diff before committing: the source is business pages, and a page
 *    is not always a place. `EXCLUDED` and `CATEGORY_FIXES` below hold what a
 *    reading of the list turned up.
 */

import { createHash } from "node:crypto";
import { parseArgs } from "node:util";
import { formatPhone, isCompletePhone } from "@ruta/shared/phone";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db, pool } from "@/db";
import { auditEvents, categories, municipalities, places } from "@/db/schema";
import { announcePlaceImport } from "./place-import-published";
import {
  haversineMeters,
  nameWords,
  sameDistinctName,
  slugify,
} from "./place-matching";

const SNAPSHOT = new URL(
  "./sources/content/santiago-rodriguez-overture-places.json",
  import.meta.url,
);
const LICENSE = "CDLA-Permissive-2.0";
const NOTE_PREFIX = "Overture Maps Foundation";

/**
 * Below this Overture's own confidence that the place exists is a coin toss,
 * and the names turn into personal pages and e-mail addresses.
 */
const MIN_CONFIDENCE = 0.45;

/** Overture `basic_category` to this app's category. Anything else is left out. */
const CATEGORY_BY_OVERTURE: Record<string, string> = {
  restaurant: "comedor",
  casual_eatery: "comedor",
  cafe: "comedor",
  coffee_shop: "comedor",
  bakery: "comedor",
  fast_food_restaurant: "comedor",
  bar: "bar",
  lounge: "bar",
  dance_club: "bar",
  food_and_beverage_store: "colmado",
  grocery_store: "colmado",
  supermarket: "colmado",
  convenience_store: "colmado",
  hotel: "hospedaje",
  lodging: "hospedaje",
  private_lodging: "hospedaje",
  pharmacy_and_drug_store: "farmacia",
  gas_station: "combustible",
  bank_or_credit_union: "banco",
  financial_service: "banco",
  hardware_home_and_garden_store: "ferreteria",
  automotive_service: "taller",
  vehicle_parts_store: "taller",
  hospital: "salud",
  health_care: "salud",
  medical_service: "salud",
  dental_clinic: "salud",
  diagnostics_imaging_or_lab_service: "salud",
  vision_or_eye_care_clinic: "salud",
  place_of_learning: "educacion",
  education: "educacion",
  elementary_school: "educacion",
  government_office: "gobierno",
  courthouse: "gobierno",
  christian_place_of_worship: "religion",
  religious_organization: "religion",
  park: "parque",
  gym: "deporte",
  sport_or_fitness_facility: "deporte",
  sport_court: "deporte",
  cultural_center: "cultura",
  community_center: "cultura",
  farm: "agro",
  agricultural_service: "agro",
};

/** Overture ids whose page is not a place on the ground, or not in the province. */
const EXCLUDED = new Set<string>([
  "13eda5ea-17aa-4205-bad6-acbc95b4ca33", // an importer filed as a bar
  "46802386-64c1-41de-98d9-c680f612d7e2", // a bottling plant filed as lodging
  "bb369046-5e88-43e2-9ed9-2df6dfb5082e", // a neighbourhood
  "113fb8a6-70cd-4128-b421-63b1920ad596", // a town in another province
  "c5b97a6c-1f84-449f-8077-e4ca85db09fd", // a second page of Chama Cafetería
]);

/** Overture ids filed under the wrong kind of place at the source. */
const CATEGORY_FIXES: Record<string, string> = {
  "d024ced9-a339-4745-82da-77244b9e88e1": "comedor", // a fried-chicken counter
  "3520bdb6-05cf-4b17-b414-ab801b2e27c9": "colmado", // a colmado
  "b76cd6af-2f8c-4d5f-874c-1d7917e39661": "agro", // an orchid nursery
  "7beeed77-4686-4437-bf53-c61f74b23bba": "agro", // a plant nursery
};

/** Overture ids whose title carries a listing number or a slip of the keyboard. */
const NAME_FIXES: Record<string, string> = {
  "5ae00fb0-deb5-4dfc-8482-877d094da1ef": "Carnicentro Sabaneta",
  "3520bdb6-05cf-4b17-b414-ab801b2e27c9": "Colmado Pérez",
  "3a991734-895e-4714-9ede-e6f9803854fa": "Parque Olegario Rodríguez",
  "d530065f-b70b-4581-9eb9-49dafbdf489a": "La Plaza Bar & Restaurant",
};

const placeSchema = z.object({
  id: z.uuid(),
  name: z.string().min(3).max(100),
  category: z.string().min(1),
  municipality: z.string().min(1),
  coordinates: z.tuple([z.number(), z.number()]),
  confidence: z.number().min(0).max(1),
  phone: z.string().optional(),
  address: z.string().optional(),
  sources: z.array(z.string()),
  sourceCategory: z.string(),
});
const snapshotSchema = z.object({
  release: z.string().min(1),
  license: z.literal(LICENSE),
  places: z.array(placeSchema),
});
type OverturePlace = z.infer<typeof placeSchema>;

const rawSchema = z.array(
  z.object({
    id: z.uuid(),
    names: z.object({ primary: z.string().nullable() }).nullable(),
    basic_category: z.string().nullable(),
    confidence: z.number().nullable(),
    phones: z.array(z.string()).nullable(),
    addresses: z
      .array(z.object({ freeform: z.string().nullable() }))
      .nullable(),
    sources: z.array(z.object({ dataset: z.string() })).nullable(),
    operating_status: z.string().nullable(),
    lng: z.number(),
    lat: z.number(),
  }),
);

export function overtureUuid(id: string): string {
  // Name-based (version 5) in the DNS namespace, as the OpenStreetMap import derives its ids.
  const namespace = Buffer.from("6ba7b8109dad11d180b400c04fd430c8", "hex");
  const hash = createHash("sha1")
    .update(Buffer.concat([namespace, Buffer.from(`overture:${id}`, "utf8")]))
    .digest();
  hash[6] = ((hash[6] ?? 0) & 0x0f) | 0x50;
  hash[8] = ((hash[8] ?? 0) & 0x3f) | 0x80;
  const hex = hash.toString("hex", 0, 16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/** A business page's title, as a place name: one line, no trailing punctuation. */
export function cleanName(value: string): string {
  return value
    .replace(/\s+/g, " ")
    .replace(/[\s.,;:-]+$/, "")
    .trim();
}

/** Titles that are an address, a handle or another alphabet rather than a name. */
export function isPlaceName(name: string): boolean {
  if (name.length < 3 || name.length > 100) return false;
  if (/@|\.com\b|https?:|_/i.test(name)) return false;
  // Latin letters, digits and ordinary punctuation only.
  return /^[\p{Script=Latin}\d\s.,'’"&()/#+°º-]+$/u.test(name);
}

function nameTokens(name: string): Set<string> {
  return new Set(nameWords(name));
}

/** Whether two names read as the same place: most words of the shorter are in the longer. */
export function sameName(a: string, b: string): boolean {
  const left = nameTokens(a);
  const right = nameTokens(b);
  if (left.size === 0 || right.size === 0) return false;
  const [small, large] =
    left.size <= right.size ? [left, right] : [right, left];
  let shared = 0;
  for (const token of small) if (large.has(token)) shared++;
  return shared / small.size >= 0.6;
}

type Known = { name: string; categoryId: string; x: number; y: number };

/**
 * Already on the map: the same name nearby, the same distinctive name (accents and case folded) in
 * the same category within 600 m, or the same kind of place at the same door. A name that is only
 * a kind or a chain ("Colmado", "Banreservas") never matches across 600 m: those are other doors.
 */
export function isKnown(place: OverturePlace, known: Known[]): boolean {
  const [lng, lat] = place.coordinates;
  return known.some((other) => {
    const meters = haversineMeters(other.x, other.y, lng, lat);
    if (meters <= 150 && sameName(other.name, place.name)) return true;
    if (
      meters <= 600 &&
      other.categoryId === place.category &&
      sameDistinctName(other.name, place.name)
    ) {
      return true;
    }
    return meters <= 25 && other.categoryId === place.category;
  });
}

const pinKey = (lng: number, lat: number) =>
  `${lng.toFixed(5)},${lat.toFixed(5)}`;

/**
 * Whether a coordinate is a pin somebody dropped rather than a lookup of a town's name.
 *
 * A page with no pin of its own is given its town's or province's centre, so several pages share
 * one exact point, or the point is a gazetteer's whole minutes of arc.
 */
export function isOwnPin(
  lng: number,
  lat: number,
  pinCounts: Map<string, number>,
): boolean {
  if ((pinCounts.get(pinKey(lng, lat)) ?? 0) > 1) return false;
  const wholeMinutes = (value: number) =>
    Math.abs(value * 60 - Math.round(value * 60)) < 1e-6;
  return !wholeMinutes(lng) && !wholeMinutes(lat);
}

async function refreshSnapshot(rawPath: string, release: string) {
  const raw = rawSchema.parse(await Bun.file(rawPath).json());
  const pinCounts = new Map<string, number>();
  for (const row of raw) {
    const key = pinKey(row.lng, row.lat);
    pinCounts.set(key, (pinCounts.get(key) ?? 0) + 1);
  }
  const candidates: OverturePlace[] = [];
  for (const row of raw) {
    if (EXCLUDED.has(row.id)) continue;
    if (!isOwnPin(row.lng, row.lat, pinCounts)) continue;
    if (row.operating_status && row.operating_status !== "open") continue;
    if ((row.confidence ?? 0) < MIN_CONFIDENCE) continue;
    const category =
      CATEGORY_FIXES[row.id] ?? CATEGORY_BY_OVERTURE[row.basic_category ?? ""];
    if (!category) continue;
    const name = NAME_FIXES[row.id] ?? cleanName(row.names?.primary ?? "");
    if (!isPlaceName(name)) continue;
    const [area] = (
      await db.execute<{ id: string }>(
        sql`select id from municipalities where ST_Contains(boundary, ST_SetSRID(ST_Point(${row.lng}, ${row.lat}), 4326)) limit 1`,
      )
    ).rows;
    if (!area) continue;
    const phone = row.phones?.find((value) => isCompletePhone(value));
    const address = row.addresses?.[0]?.freeform?.trim();
    candidates.push({
      id: row.id,
      name,
      category,
      municipality: area.id,
      coordinates: [row.lng, row.lat],
      confidence: Math.round((row.confidence ?? 0) * 100) / 100,
      ...(phone ? { phone: formatPhone(phone) } : {}),
      ...(address ? { address } : {}),
      sources: [...new Set((row.sources ?? []).map((s) => s.dataset))],
      sourceCategory: row.basic_category ?? "",
    });
  }

  // What is already on the map from another source wins: it carries hours and reviewed names.
  const existing = (
    await db.execute<Known>(
      sql`select name, category_id as "categoryId", ST_X(location) as x, ST_Y(location) as y from places where status = 'published' and (review_note is null or review_note not like ${`${NOTE_PREFIX}%`})`,
    )
  ).rows;
  const kept: OverturePlace[] = [];
  // The surest record first, so a repeated page loses to its better copy.
  for (const place of candidates.sort(
    (a, b) => b.confidence - a.confidence || a.id.localeCompare(b.id),
  )) {
    const taken = kept.map((other) => ({
      name: other.name,
      categoryId: other.category,
      x: other.coordinates[0],
      y: other.coordinates[1],
    }));
    // One business with two pages has two pins, sometimes a kilometre apart. Two colmados are not.
    const repeated = kept.some(
      (other) =>
        other.municipality === place.municipality &&
        sameDistinctName(other.name, place.name),
    );
    if (repeated || isKnown(place, existing) || isKnown(place, taken)) continue;
    kept.push(place);
  }
  kept.sort((a, b) => a.id.localeCompare(b.id));
  await Bun.write(
    SNAPSHOT,
    `${JSON.stringify({ release, license: LICENSE, places: kept }, null, 2)}\n`,
  );
  console.log(
    `snapshot: ${raw.length} rows in the box, ${candidates.length} usable, ${kept.length} not on the map yet`,
  );
}

export async function importOverturePlaces() {
  const snapshot = snapshotSchema.parse(await Bun.file(SNAPSHOT).json());
  const categoryIds = new Set(
    (await db.select({ id: categories.id }).from(categories)).map((c) => c.id),
  );
  const municipalityIds = new Set(
    (await db.select({ id: municipalities.id }).from(municipalities)).map(
      (m) => m.id,
    ),
  );
  const byMunicipality: Record<string, number> = {};
  const byCategory: Record<string, number> = {};
  const ids: string[] = [];
  for (const place of snapshot.places) {
    // A snapshot naming a category or municipality the database lacks is a mapping mistake.
    if (
      !categoryIds.has(place.category) ||
      !municipalityIds.has(place.municipality)
    )
      throw new Error(
        `${place.name}: unknown category or municipality (${place.category}, ${place.municipality}); run scripts/db/seed.ts first`,
      );
    const id = overtureUuid(place.id);
    const values = {
      slug: `${slugify(place.name) || "lugar"}-${place.municipality}-o${place.id.slice(0, 8)}`,
      name: place.name,
      categoryId: place.category,
      municipalityId: place.municipality,
      location: { x: place.coordinates[0], y: place.coordinates[1] },
      address: place.address ?? null,
      businessDetails: place.phone
        ? { contactPhone: place.phone, whatsapp: "", openingHours: "" }
        : null,
      reviewNote: `${NOTE_PREFIX} (${LICENSE}), release ${snapshot.release}; overture:${place.id}`,
    };
    await db
      .insert(places)
      .values({
        id,
        ...values,
        locationSource: "map",
        status: "published",
        publishedAt: new Date(),
        createdByUserId: null,
      })
      .onConflictDoUpdate({
        target: places.id,
        set: { ...values, updatedAt: new Date() },
        where: sql`${places.createdByUserId} IS NULL`,
      });
    ids.push(id);
    byMunicipality[place.municipality] =
      (byMunicipality[place.municipality] ?? 0) + 1;
    byCategory[place.category] = (byCategory[place.category] ?? 0) + 1;
  }

  // Rows an earlier snapshot brought in and this one no longer lists.
  const removed = await db
    .delete(places)
    .where(
      sql`${places.reviewNote} like ${`${NOTE_PREFIX}%`} and ${places.createdByUserId} is null and ${places.id} not in ${ids.length ? ids : [overtureUuid("none")]}`,
    )
    .returning({ id: places.id });

  await db.insert(auditEvents).values({
    actorUserId: null,
    action: "places.overture_imported",
    subjectType: "places_batch",
    subjectId: null,
    municipalityId: null,
    metadata: {
      source: "Overture Maps Foundation",
      license: LICENSE,
      release: snapshot.release,
      count: ids.length,
      removed: removed.length,
      byMunicipality,
      byCategory,
    },
  });
  return {
    count: ids.length,
    removed: removed.length,
    byMunicipality,
    byCategory,
  };
}

async function main() {
  const { values } = parseArgs({
    options: { raw: { type: "string" }, release: { type: "string" } },
  });
  if (values.raw) {
    if (!values.release) throw new Error("--raw needs --release <release>");
    await refreshSnapshot(values.raw, values.release);
  }
  const result = await importOverturePlaces();
  await announcePlaceImport();
  console.log(
    `Overture places: ${result.count} on the map, ${result.removed} removed`,
  );
  console.log(`by municipality: ${JSON.stringify(result.byMunicipality)}`);
  console.log(`by category: ${JSON.stringify(result.byCategory)}`);
}

if (import.meta.main) {
  main()
    .catch((error) => {
      console.error("Overture import failed:", error);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}

/**
 * Imports road routes from a town's central park to a landmark outside it.
 *
 * `import-osm-route.ts` brings in the one named footpath OpenStreetMap has in
 * the province. These are the rides people already make: from the park to the
 * dam, from the park to a photo stop. Both ends are OpenStreetMap features and
 * the line between them follows OpenStreetMap roads, as the OSRM router traces
 * it. No coordinate is drawn by hand.
 *
 * What it does not say: that the road is safe, signposted or has services.
 * Duration assumes 12 km/h on a bicycle without elevation; difficulty is by
 * distance only (<=5 km easy, <=15 km moderate, else hard).
 *
 * Offline replay (needs an existing contact-verified staff account):
 *   bun --env-file=.env scripts/db/import-landmark-routes.ts --staff-user-id=<id>
 * Trace the lines again with the public OSRM server, then import:
 *   bun --env-file=.env scripts/db/import-landmark-routes.ts --staff-user-id=<id> --refresh
 *
 * Each route goes through the same submitRoute and decideRoute services a
 * member's route does, so validation, measurement, audit and the offline
 * snapshot all happen as usual. A route is found again through its import audit
 * event; one whose line changed fails instead of overwriting a published route.
 */
import { createHash } from "node:crypto";
import { parseArgs } from "node:util";
import { submitRouteInput } from "@ruta/contracts";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, pool } from "@/db";
import { auditEvents, ecoRoutes, memberProfiles, user } from "@/db/schema";
import { recordAudit } from "@/lib/audit";
import {
  assertModerates,
  requireModerator,
} from "@/modules/access/permissions";
import { toViewer } from "@/modules/access/viewer";
import { decideRoute, submitRoute } from "@/modules/routes/service";

const SNAPSHOT = new URL(
  "./sources/content/santiago-rodriguez-osm-landmark-routes.geojson",
  import.meta.url,
);
const ROUTER = "https://router.project-osrm.org";
const ACTION = "route.landmarkImported";

/** Ends are OpenStreetMap features (`osm:`) or a landmark of the base seed (`seed:`). */
const ROUTES = [
  {
    key: "moncion-presa",
    name: "De Monción a la presa",
    description:
      "Recorrido por carretera desde el parque central de Monción hasta la Presa de Monción, sobre el río Mao. Lleve agua y sombrero y salga temprano; la vía se comparte con vehículos.",
    from: { name: "Parque Central de Monción", ref: "osm:way/493307705" },
    to: { name: "Presa de Monción", ref: "osm:way/49190186" },
    // The dam wall sits on the municipal boundary; this end is 100 m inside it.
    stops: [
      [-71.1501753, 19.4108604],
      [-71.1197, 19.4063],
    ],
  },
  {
    key: "sabaneta-mata-del-jobo",
    name: "De Sabaneta al Parador Fotográfico Mata del Jobo",
    description:
      "Recorrido por carretera desde el parque central de Sabaneta hasta el Parador Fotográfico de Mata del Jobo. Lleve agua y sombrero y salga temprano; la vía se comparte con vehículos.",
    from: {
      name: "Parque Central de Sabaneta",
      ref: "seed:parque-central-sabaneta",
    },
    to: {
      name: "Parador Fotográfico Mata del Jobo",
      ref: "osm:node/14100122920",
    },
    stops: [
      [-71.3418, 19.4757],
      [-71.3111387, 19.453749],
    ],
  },
  {
    key: "sabaneta-caimito",
    name: "De Sabaneta al Parador Fotográfico Caimito",
    description:
      "Recorrido por carretera desde el parque central de Sabaneta hasta el Parador Fotográfico de Caimito. Lleve agua y sombrero y salga temprano; la vía se comparte con vehículos.",
    from: {
      name: "Parque Central de Sabaneta",
      ref: "seed:parque-central-sabaneta",
    },
    to: { name: "Parador Fotográfico Caimito", ref: "osm:node/14100139568" },
    stops: [
      [-71.3418, 19.4757],
      [-71.2823441, 19.4957868],
    ],
  },
] as const;

const coordinate = z.tuple([
  z.number().min(-180).max(180),
  z.number().min(-90).max(90),
]);
const snapshotSchema = z.object({
  type: z.literal("FeatureCollection"),
  provenance: z.object({
    source: z.literal("OpenStreetMap"),
    license: z.literal("ODbL-1.0"),
    attribution: z.string(),
    router: z.url(),
    retrievedAt: z.iso.datetime(),
  }),
  features: z.array(
    z.object({
      type: z.literal("Feature"),
      geometry: z.object({
        type: z.literal("LineString"),
        coordinates: z.array(coordinate).min(2).max(500),
      }),
      properties: z.object({
        key: z.string().min(1),
        from: z.object({ name: z.string(), ref: z.string() }),
        to: z.object({ name: z.string(), ref: z.string() }),
      }),
    }),
  ),
});
const routerSchema = z.object({
  code: z.literal("Ok"),
  routes: z
    .array(
      z.object({
        geometry: z.object({
          type: z.literal("LineString"),
          coordinates: z.array(coordinate).min(2),
        }),
      }),
    )
    .min(1),
});

function requestId(key: string, operation: string): string {
  const bytes = createHash("sha256")
    .update(`ruta:landmark-route:${key}:${operation}`)
    .digest();
  bytes[6] = ((bytes[6] ?? 0) & 15) | 0x50;
  bytes[8] = ((bytes[8] ?? 0) & 63) | 0x80;
  const hex = bytes.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

async function refreshSnapshot() {
  const features = [];
  for (const route of ROUTES) {
    const stops = route.stops.map(([lng, lat]) => `${lng},${lat}`).join(";");
    const response = await fetch(
      `${ROUTER}/route/v1/driving/${stops}?overview=full&geometries=geojson`,
      { signal: AbortSignal.timeout(60_000) },
    );
    if (!response.ok) throw new Error(`${route.key}: HTTP ${response.status}`);
    const traced = routerSchema.parse(await response.json());
    features.push({
      type: "Feature",
      geometry: traced.routes[0]?.geometry,
      properties: { key: route.key, from: route.from, to: route.to },
    });
    // The public server asks for one request a second at most.
    await Bun.sleep(1_500);
  }
  const snapshot = snapshotSchema.parse({
    type: "FeatureCollection",
    provenance: {
      source: "OpenStreetMap",
      license: "ODbL-1.0",
      attribution: "© OpenStreetMap contributors",
      router: ROUTER,
      retrievedAt: new Date().toISOString(),
    },
    features,
  });
  await Bun.write(SNAPSHOT, `${JSON.stringify(snapshot, null, 2)}\n`);
}

const { values } = parseArgs({
  args: Bun.argv.slice(2),
  options: {
    "staff-user-id": { type: "string" },
    refresh: { type: "boolean", default: false },
  },
  strict: true,
});
if (!values["staff-user-id"])
  throw new Error(
    "Pass --staff-user-id for an existing authorized staff account",
  );

try {
  const [account] = await db
    .select({
      profile: memberProfiles,
      emailVerified: user.emailVerified,
      phoneVerified: user.phoneNumberVerified,
      image: user.image,
    })
    .from(memberProfiles)
    .innerJoin(user, eq(user.id, memberProfiles.userId))
    .where(eq(user.id, values["staff-user-id"]))
    .limit(1);
  if (!account) throw new Error("Staff account/profile not found");
  const staff = requireModerator(
    toViewer(values["staff-user-id"], account.profile, {
      image: account.image,
      contactVerified: account.emailVerified || account.phoneVerified === true,
    }),
  );
  if (values.refresh) await refreshSnapshot();
  const snapshot = snapshotSchema.parse(await Bun.file(SNAPSHOT).json());
  const snapshotSha256 = createHash("sha256")
    .update(await Bun.file(SNAPSHOT).text())
    .digest("hex");

  for (const route of ROUTES) {
    const feature = snapshot.features.find(
      (item) => item.properties.key === route.key,
    );
    if (!feature) throw new Error(`${route.key}: absent from the snapshot`);
    const measured = await db.execute<{
      inside: boolean;
      municipality_id: string;
      meters: number;
    }>(sql`
      with route as (select ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(feature.geometry)}), 4326) as path)
      select ST_CoveredBy(path, (select ST_Union(boundary) from municipalities)) as inside,
        m.id as municipality_id, round(ST_Length(path::geography))::int as meters
      from route join municipalities m on ST_Covers(m.boundary, ST_StartPoint(path))
      order by m.id limit 1
    `);
    const area = measured.rows[0];
    if (!area?.inside)
      throw new Error(`${route.key}: the line leaves the municipal polygons`);
    assertModerates(staff, area.municipality_id);
    const durationMinutes = Math.max(5, Math.ceil((area.meters / 12000) * 60));
    const difficulty =
      area.meters <= 5000 ? "easy" : area.meters <= 15000 ? "moderate" : "hard";
    const input = submitRouteInput.parse({
      requestId: requestId(route.key, "submit"),
      name: route.name,
      description: route.description,
      categoryId: "ciclismo",
      path: feature.geometry.coordinates.map(([lng, lat]) => ({ lng, lat })),
      durationMinutes,
      difficulty,
      services: [],
    });
    const note = `Trazado por carretera sobre OpenStreetMap (ODbL 1.0), de ${route.from.ref} a ${route.to.ref}. No es una certificación de seguridad: tiempo y dificultad estimados solo por distancia; sin elevación ni servicios verificados.`;

    const lock = await pool.connect();
    try {
      await lock.query("select pg_advisory_lock(hashtext($1))", [
        `landmark-route:${route.key}`,
      ]);
      const existing = await db
        .select()
        .from(ecoRoutes)
        .where(
          sql`${ecoRoutes.id}::text in (
            select subject_id from audit_events
            where action = ${ACTION} and metadata->>'key' = ${route.key}
          )`,
        );
      if (existing.length > 1)
        throw new Error(`${route.key}: more than one route carries this key`);
      const previous = existing[0];
      if (
        previous &&
        (previous.name !== input.name ||
          previous.distanceMeters !== area.meters ||
          JSON.stringify(
            previous.path.map(({ x, y }) => ({ lng: x, lat: y })),
          ) !== JSON.stringify(input.path))
      )
        throw new Error(
          `${route.key}: the published route differs; review it instead of overwriting`,
        );
      const routeId = previous?.id ?? (await submitRoute(staff, input)).id;
      if (!previous || previous.status === "pending")
        await decideRoute(staff, {
          requestId: requestId(route.key, `publish:${routeId}`),
          id: routeId,
          status: "published",
          note,
        });
      else if (previous.status !== "published")
        throw new Error(`${route.key}: was rejected; not republishing it`);
      const [audit] = await db
        .select({ id: auditEvents.id })
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.action, ACTION),
            eq(auditEvents.subjectId, routeId),
          ),
        )
        .limit(1);
      if (!audit)
        await recordAudit({
          actorUserId: staff.userId,
          action: ACTION,
          subjectType: "route",
          subjectId: routeId,
          municipalityId: area.municipality_id,
          metadata: {
            key: route.key,
            source: "OpenStreetMap",
            license: snapshot.provenance.license,
            router: snapshot.provenance.router,
            retrievedAt: snapshot.provenance.retrievedAt,
            from: route.from.ref,
            to: route.to.ref,
            snapshotSha256,
            durationRule: "distance / 12 km/h, no elevation",
            difficultyRule: "<=5 km easy; <=15 km moderate; otherwise hard",
          },
        });
      console.log(
        `${route.name}: ${area.meters} m, ${durationMinutes} min, ${difficulty}${previous ? " (already imported)" : ""}`,
      );
    } finally {
      await lock.query("select pg_advisory_unlock(hashtext($1))", [
        `landmark-route:${route.key}`,
      ]);
      lock.release();
    }
  }
} finally {
  await pool.end();
}

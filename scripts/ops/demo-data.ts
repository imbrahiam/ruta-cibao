/** Queue the demo PDFs, wait for the worker and print the database counts. */
import { and, eq, isNull, sql } from "drizzle-orm";
import { db, pool } from "@/db";
import { weeklyReports } from "@/db/schema";
import { dispatch } from "@/lib/jobs/dispatch";
import { QUEUES } from "@/lib/jobs/queues";
import { assertLocal } from "./demo-env";

const RENDER_TIMEOUT_MS = 120_000;

const unrendered = () =>
  db
    .select({ id: weeklyReports.id })
    .from(weeklyReports)
    .where(
      and(
        eq(weeklyReports.status, "ready"),
        isNull(weeklyReports.pdfStorageKey),
      ),
    );

async function renderReports(): Promise<void> {
  const pending = await unrendered();
  for (const report of pending) {
    await dispatch(QUEUES.reportsRender, { reportId: report.id });
  }
  const deadline = Date.now() + RENDER_TIMEOUT_MS;
  while ((await unrendered()).length > 0) {
    if (Date.now() > deadline) {
      throw new Error(
        "the worker did not render the weekly PDFs; see .tooling/demo/worker.log",
      );
    }
    await Bun.sleep(2_000);
  }
  console.log(`weekly report PDFs rendered now: ${pending.length}`);
}

async function counts(): Promise<void> {
  const { rows } = await db.execute<{ what: string; total: number }>(sql`
    select * from (values
      ('published places', (select count(*)::int from places where status = 'published')),
      ('categories', (select count(*)::int from categories)),
      ('municipalities with boundary', (select count(*)::int from municipalities where boundary is not null)),
      ('roads', (select count(*)::int from roads)),
      ('published eco routes', (select count(*)::int from eco_routes where status = 'published')),
      ('traffic reports', (select count(*)::int from traffic_reports)),
      ('traffic reports active now', (select count(*)::int from traffic_reports where status = 'active' and expires_at > now())),
      ('consultations', (select count(*)::int from consultations)),
      ('consultation photos', (select count(*)::int from consultation_photos)),
      ('users', (select count(*)::int from "user")),
      ('weekly reports', (select count(*)::int from weekly_reports)),
      ('weekly reports with PDF', (select count(*)::int from weekly_reports where pdf_storage_key is not null)),
      ('business claims', (select count(*)::int from business_claims))
    ) as t(what, total)
  `);
  console.log("\nin the database:");
  for (const row of rows)
    console.log(`  ${String(row.total).padStart(5)}  ${row.what}`);
}

async function main(): Promise<void> {
  assertLocal(process.env);
  await renderReports();
  await counts();
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());

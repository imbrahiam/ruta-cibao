/** Queue the demo PDFs, wait for the worker and print the database counts. */
import { sql } from "drizzle-orm";
import { db, pool } from "@/db";
import { weeklyReports } from "@/db/schema";
import { dispatch } from "@/lib/jobs/dispatch";
import { QUEUES } from "@/lib/jobs/queues";
import { assertLocal } from "./demo-env";
import { describeReports, type ReportState, unfinished } from "./demo-reports";

const RENDER_TIMEOUT_MS = 120_000;

const unrendered = async () =>
  unfinished(
    await db
      .select({
        id: weeklyReports.id,
        municipalityId: weeklyReports.municipalityId,
        periodStart: weeklyReports.periodStart,
        status: weeklyReports.status,
        pdfStorageKey: weeklyReports.pdfStorageKey,
        failureReason: weeklyReports.failureReason,
      })
      .from(weeklyReports),
  );

/** A failed report has no figures to render, so waiting would not help it. */
function refuseFailed(reports: ReportState[]): void {
  const failed = reports.filter((report) => report.status === "failed");
  if (failed.length > 0) {
    throw new Error(`weekly reports failed:\n${describeReports(failed)}`);
  }
}

async function renderReports(): Promise<void> {
  let waiting = await unrendered();
  refuseFailed(waiting);
  const ready = waiting.filter((report) => report.status === "ready");
  for (const report of ready) {
    await dispatch(QUEUES.reportsRender, { reportId: report.id });
  }
  const deadline = Date.now() + RENDER_TIMEOUT_MS;
  while (waiting.length > 0) {
    if (Date.now() > deadline) {
      throw new Error(
        `weekly reports without a PDF; see .tooling/demo/worker.log\n${describeReports(waiting)}`,
      );
    }
    await Bun.sleep(2_000);
    waiting = await unrendered();
    refuseFailed(waiting);
  }
  console.log(`weekly report PDFs rendered now: ${ready.length}`);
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

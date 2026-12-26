/** When the demo's weekly reports are done, and what to say when they are not. */
import type { WeeklyReport } from "@/db/schema";

export type ReportState = Pick<
  WeeklyReport,
  | "id"
  | "municipalityId"
  | "periodStart"
  | "status"
  | "pdfStorageKey"
  | "failureReason"
>;

/** Every report without a PDF, whatever its status. */
export function unfinished(reports: ReportState[]): ReportState[] {
  return reports.filter(
    (report) => report.status !== "ready" || !report.pdfStorageKey,
  );
}

export function describeReports(reports: ReportState[]): string {
  return reports
    .map(
      (report) =>
        `  ${report.municipalityId}, week of ${report.periodStart.toISOString().slice(0, 10)} (${report.id}): ${report.status}, ${report.failureReason ?? "no PDF"}`,
    )
    .join("\n");
}

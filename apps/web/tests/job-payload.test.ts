import { describe, expect, test } from "bun:test";
import { jobPayload, type QUEUES } from "@/lib/jobs/queues";

/**
 * A job created by a schedule arrives with no data. The weekly report reads an
 * optional period from its payload, and failed on exactly that every Monday.
 */
describe("jobPayload", () => {
  test("a scheduled job without data reads as an empty payload", () => {
    const { periodStart, municipalityId } =
      jobPayload<typeof QUEUES.reportsWeekly>(null);
    expect(periodStart).toBeUndefined();
    expect(municipalityId).toBeUndefined();
    expect(jobPayload<typeof QUEUES.reportsWeekly>(undefined)).toEqual({});
  });

  test("a job sent with data keeps it", () => {
    expect(
      jobPayload<typeof QUEUES.reportsWeekly>({ municipalityId: "moncion" }),
    ).toEqual({ municipalityId: "moncion" });
  });
});

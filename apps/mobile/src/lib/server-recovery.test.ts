import { expect, test } from "bun:test";
import { createServerRecovery } from "./server-recovery";

const unreachable = (error: unknown) => error === "down";

test("a success after the server stopped answering is a recovery, once", () => {
  const recovery = createServerRecovery(unreachable);
  recovery.failed("down");
  expect(recovery.answered({ items: [] })).toBe(true);
  expect(recovery.answered({ items: [] })).toBe(false);
});

test("a success without an earlier outage is not a recovery", () => {
  const recovery = createServerRecovery(unreachable);
  expect(recovery.answered({})).toBe(false);
  recovery.failed("rejected");
  expect(recovery.answered({})).toBe(false);
});

test("a saved offline copy does not count as the server answering", () => {
  const recovery = createServerRecovery(unreachable);
  recovery.failed("down");
  expect(recovery.answered({ savedCopyAt: "2026-12-01" })).toBe(false);
  expect(recovery.answered({ features: [] })).toBe(true);
});

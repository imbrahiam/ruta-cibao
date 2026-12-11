import { describe, expect, test } from "bun:test";
import { trustState } from "@/modules/places/trust";

const none = { confirmedWeight: 0, doubtWeight: 0 };

describe("trustState", () => {
  test("an import within 14 days is established, not new", () => {
    expect(trustState({ ...none, ageDays: 3, submitted: false })).toBe(
      "established",
    );
  });

  test("a member's place is new for 14 days, then established", () => {
    expect(trustState({ ...none, ageDays: 14, submitted: true })).toBe("new");
    expect(trustState({ ...none, ageDays: 15, submitted: true })).toBe(
      "established",
    );
  });

  test("doubt outranks newness and confirmation", () => {
    expect(
      trustState({
        confirmedWeight: 3,
        doubtWeight: 3,
        ageDays: 1,
        submitted: true,
      }),
    ).toBe("doubted");
  });

  test("three confirmations read as confirmed", () => {
    expect(
      trustState({
        confirmedWeight: 3,
        doubtWeight: 0,
        ageDays: 40,
        submitted: false,
      }),
    ).toBe("confirmed");
  });
});

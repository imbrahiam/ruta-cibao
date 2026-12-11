import { describe, expect, test } from "bun:test";
import { refusesCode, signInErrorKey } from "./errors";

describe("refusesCode", () => {
  test("a wrong, expired or spent code is refused", () => {
    expect(refusesCode(signInErrorKey({ code: "INVALID_OTP" }))).toBe(true);
    expect(refusesCode(signInErrorKey({ code: "OTP_EXPIRED" }))).toBe(true);
    expect(refusesCode(signInErrorKey({ code: "TOO_MANY_ATTEMPTS" }))).toBe(
      true,
    );
  });

  test("a rate limit or a failed request says nothing about the code", () => {
    expect(refusesCode(signInErrorKey({ status: 429 }))).toBe(false);
    expect(refusesCode(signInErrorKey({ status: 503 }))).toBe(false);
    expect(refusesCode(signInErrorKey(null))).toBe(false);
  });
});

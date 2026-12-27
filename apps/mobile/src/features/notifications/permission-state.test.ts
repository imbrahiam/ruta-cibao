import { expect, test } from "bun:test";
import { pushPermission } from "./permission-state";

test("a permission the system can still ask for is one tap away, never a trip to Settings", () => {
  expect(
    pushPermission({
      granted: false,
      status: "undetermined",
      canAskAgain: true,
    }),
  ).toBe("undetermined");
  // Android before its prompt, or after one refusal.
  expect(
    pushPermission({ granted: false, status: "denied", canAskAgain: true }),
  ).toBe("undetermined");
});

test("only a refusal the system will not ask about again sends the person to Settings", () => {
  expect(
    pushPermission({ granted: false, status: "denied", canAskAgain: false }),
  ).toBe("denied");
});

test("an allowed permission is granted, provisional included", () => {
  expect(
    pushPermission({ granted: true, status: "granted", canAskAgain: true }),
  ).toBe("granted");
  expect(
    pushPermission(
      { granted: false, status: "undetermined", canAskAgain: true },
      true,
    ),
  ).toBe("granted");
});

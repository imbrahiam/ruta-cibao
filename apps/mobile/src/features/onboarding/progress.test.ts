import { expect, test } from "bun:test";
import { LOCATION_STEP, parseProgress, startStep } from "./progress";

test("a missing or unreadable file is a first run", () => {
  expect(parseProgress(null)).toEqual({
    welcomed: false,
    locationChoice: false,
  });
  expect(parseProgress("{not json")).toEqual({
    welcomed: false,
    locationChoice: false,
  });
  expect(parseProgress('{"welcomed":"yes"}').welcomed).toBe(false);
});

test("a saved choice reads back", () => {
  const saved = JSON.stringify({ welcomed: true, locationChoice: true });
  expect(parseProgress(saved)).toEqual({
    welcomed: true,
    locationChoice: true,
  });
});

test("a first run opens on the first page", () => {
  expect(startStep(parseProgress(null), true)).toBe(0);
});

test("a finished welcome never opens again, even with location undecided", () => {
  const done = parseProgress('{"welcomed":true,"locationChoice":true}');
  expect(startStep(done, true)).toBeNull();
  expect(startStep(done, false)).toBeNull();
});

test("the location page returns only while the system was never asked", () => {
  const seen = parseProgress('{"welcomed":true,"locationChoice":false}');
  expect(startStep(seen, true)).toBe(LOCATION_STEP);
  expect(startStep(seen, false)).toBeNull();
});

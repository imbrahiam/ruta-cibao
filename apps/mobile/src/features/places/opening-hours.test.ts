import { describe, expect, test } from "bun:test";
import { isEveryDay, parseOpeningHours, shortTime } from "./opening-hours";

describe("parseOpeningHours", () => {
  test("a day run with two time runs", () => {
    expect(parseOpeningHours("Mo-Fr 08:00-12:00, 14:00-18:00")).toEqual({
      always: false,
      rules: [
        {
          days: [{ from: "Mo", to: "Fr" }],
          times: [
            { from: "08:00", to: "12:00" },
            { from: "14:00", to: "18:00" },
          ],
        },
      ],
    });
  });

  test("past midnight, times alone, and 24/7", () => {
    expect(parseOpeningHours("Th-Su 17:00-01:00")).toEqual({
      always: false,
      rules: [
        {
          days: [{ from: "Th", to: "Su" }],
          times: [{ from: "17:00", to: "01:00" }],
        },
      ],
    });
    expect(parseOpeningHours("06:30-21:00")).toEqual({
      always: false,
      rules: [{ days: null, times: [{ from: "06:30", to: "21:00" }] }],
    });
    expect(parseOpeningHours("24/7")).toEqual({ always: true });
  });

  test("several rules, day lists and closed days", () => {
    expect(
      parseOpeningHours("Mo,We 08:00-12:00, Sa 09:00-12:00; Su off"),
    ).toEqual({
      always: false,
      rules: [
        {
          days: [
            { from: "Mo", to: "Mo" },
            { from: "We", to: "We" },
          ],
          times: [{ from: "08:00", to: "12:00" }],
        },
        {
          days: [{ from: "Sa", to: "Sa" }],
          times: [{ from: "09:00", to: "12:00" }],
        },
        { days: [{ from: "Su", to: "Su" }], times: null },
      ],
    });
  });

  test("free text and forms it does not know stay as written", () => {
    expect(
      parseOpeningHours("Lunes a sábado de 8:00 a. m. a 6:00 p. m."),
    ).toBeNull();
    expect(parseOpeningHours("Mo-Fr")).toBeNull();
    expect(parseOpeningHours("PH off")).toBeNull();
    expect(parseOpeningHours("Mo-Fr sunrise-sunset")).toBeNull();
    expect(parseOpeningHours("")).toBeNull();
  });
});

test("shortTime and isEveryDay", () => {
  expect(shortTime("08:00")).toBe("8:00");
  expect(shortTime("17:30")).toBe("17:30");
  expect(isEveryDay(null)).toBe(true);
  expect(isEveryDay([{ from: "Mo", to: "Su" }])).toBe(true);
  expect(isEveryDay([{ from: "Mo", to: "Sa" }])).toBe(false);
});

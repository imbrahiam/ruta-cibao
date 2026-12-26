import { describe, expect, test } from "bun:test";
import {
  dayRunsOf,
  hoursStatus,
  isEveryDay,
  localClock,
  parseOpeningHours,
  scheduleRows,
  shortTime,
  wallTime,
  weekSchedule,
} from "./opening-hours";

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

/** A moment in Santo Domingo (UTC-4): 2026-12-14 is a Monday. */
function at(day: number, time: string) {
  return new Date(
    `2026-12-${String(14 + day).padStart(2, "0")}T${time}:00-04:00`,
  );
}

function hours(raw: string) {
  const parsed = parseOpeningHours(raw);
  if (!parsed) throw new Error(raw);
  return parsed;
}

describe("hoursStatus", () => {
  const split = hours("Mo-Fr 08:00-12:00,14:00-18:00; Sa 08:00-12:00");

  test("open in a shift, closed between shifts and after the last", () => {
    expect(hoursStatus(split, at(0, "09:15"))).toEqual({
      state: "open",
      next: { day: 0, time: "12:00", inDays: 0 },
    });
    expect(hoursStatus(split, at(2, "12:30"))).toEqual({
      state: "closed",
      next: { day: 2, time: "14:00", inDays: 0 },
    });
    expect(hoursStatus(split, at(3, "19:00"))).toEqual({
      state: "closed",
      next: { day: 4, time: "08:00", inDays: 1 },
    });
  });

  test("a closed Sunday opens again on Monday", () => {
    expect(hoursStatus(split, at(5, "13:00"))).toEqual({
      state: "closed",
      next: { day: 0, time: "08:00", inDays: 2 },
    });
    expect(hoursStatus(split, at(6, "10:00"))).toEqual({
      state: "closed",
      next: { day: 0, time: "08:00", inDays: 1 },
    });
  });

  test("past midnight, also from Sunday into Monday", () => {
    const night = hours("Th-Su 17:00-01:00");
    expect(hoursStatus(night, at(4, "00:30"))).toEqual({
      state: "open",
      next: { day: 4, time: "01:00", inDays: 0 },
    });
    expect(hoursStatus(night, at(3, "23:00"))).toEqual({
      state: "open",
      next: { day: 4, time: "01:00", inDays: 1 },
    });
    // Monday 00:30 is still Sunday's night.
    expect(hoursStatus(night, at(0, "00:30"))).toEqual({
      state: "open",
      next: { day: 0, time: "01:00", inDays: 0 },
    });
    expect(hoursStatus(night, at(0, "02:00"))).toEqual({
      state: "closed",
      next: { day: 3, time: "17:00", inDays: 3 },
    });
  });

  test("a day list, always open, and never open", () => {
    const list = hours("Mo,We,Fr 09:00-13:00");
    expect(hoursStatus(list, at(1, "10:00"))).toEqual({
      state: "closed",
      next: { day: 2, time: "09:00", inDays: 1 },
    });
    expect(hoursStatus(list, at(4, "12:59"))).toEqual({
      state: "open",
      next: { day: 4, time: "13:00", inDays: 0 },
    });
    expect(hoursStatus(hours("24/7"), at(2, "03:00"))).toEqual({
      state: "always",
    });
    expect(hoursStatus(hours("Mo-Su 00:00-24:00"), at(2, "03:00"))).toEqual({
      state: "always",
    });
    expect(hoursStatus(hours("Mo-Su off"), at(2, "03:00"))).toEqual({
      state: "closed",
      next: null,
    });
  });

  test("the clock is Santo Domingo's, whatever the device's zone", () => {
    // 23:30 UTC on Monday is 19:30 on Monday in Santo Domingo.
    expect(localClock(new Date("2026-12-14T23:30:00Z"))).toEqual({
      day: 0,
      minute: 19 * 60 + 30,
    });
    expect(wallTime("14:00").toISOString()).toBe("2000-01-03T18:00:00.000Z");
  });
});

describe("week schedule and rows", () => {
  test("later rules replace earlier ones for their days", () => {
    const week = weekSchedule(hours("Mo-Sa 08:00-18:00; Sa 08:00-12:00"));
    expect(week[0]).toEqual([{ from: "08:00", to: "18:00" }]);
    expect(week[5]).toEqual([{ from: "08:00", to: "12:00" }]);
    expect(week[6]).toEqual([]);
  });

  test("one row per distinct schedule, closed days left out", () => {
    expect(
      scheduleRows(
        weekSchedule(hours("Mo-Fr 08:00-12:00,14:00-18:00; Sa 08:00-12:00")),
      ),
    ).toEqual([
      {
        days: [0, 1, 2, 3, 4],
        times: [
          { from: "08:00", to: "12:00" },
          { from: "14:00", to: "18:00" },
        ],
      },
      { days: [5], times: [{ from: "08:00", to: "12:00" }] },
    ]);
    expect(scheduleRows(weekSchedule(hours("Mo,We,Fr 09:00-13:00")))).toEqual([
      { days: [0, 2, 4], times: [{ from: "09:00", to: "13:00" }] },
    ]);
  });

  test("days as runs to say", () => {
    expect(dayRunsOf([0, 1, 2, 3, 4])).toEqual([{ from: "Mo", to: "Fr" }]);
    expect(dayRunsOf([5, 6])).toEqual([
      { from: "Sa", to: "Sa" },
      { from: "Su", to: "Su" },
    ]);
    expect(dayRunsOf([0, 2, 3, 4, 6])).toEqual([
      { from: "Mo", to: "Mo" },
      { from: "We", to: "Fr" },
      { from: "Su", to: "Su" },
    ]);
  });
});

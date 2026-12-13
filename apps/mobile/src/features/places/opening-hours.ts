/**
 * Opening hours as OpenStreetMap writes them ("Mo-Fr 08:00-12:00,
 * 14:00-18:00", "Th-Su 17:00-01:00", "24/7"), read into rules the place page
 * can say in Spanish. Owners also type free text ("Lunes a sábado de 8:00 a.
 * m. a 6:00 p. m."): anything outside the common OSM forms gives `null` and
 * the page shows the text as it was written.
 */

export const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/** A run of days, `from` to `to` (one day when they are the same). */
export type DayRun = { from: Weekday; to: Weekday };
/** "08:00" style times, as written. */
export type TimeRun = { from: string; to: string };

export type HoursRule = {
  /** `null`: every day (a rule with no days). */
  days: DayRun[] | null;
  /** `null`: closed those days. */
  times: TimeRun[] | null;
};

export type OpeningHours =
  | { always: true }
  | { always: false; rules: HoursRule[] };

const DAY = "(?:Mo|Tu|We|Th|Fr|Sa|Su)";
const DAYS = new RegExp(`^${DAY}(?:-${DAY})?(?:,${DAY}(?:-${DAY})?)*$`);
const TIME = /^([01]?\d|2[0-4]):([0-5]\d)$/;

function dayRuns(spec: string): DayRun[] {
  return spec.split(",").map((part) => {
    const [from, to = from] = part.split("-") as [Weekday, Weekday?];
    return { from, to };
  });
}

function timeRuns(spec: string): TimeRun[] | null {
  const runs: TimeRun[] = [];
  for (const part of spec.split(",")) {
    const [from, to, ...rest] = part.trim().split("-");
    if (!from || !to || rest.length || !TIME.test(from) || !TIME.test(to)) {
      return null;
    }
    runs.push({ from, to });
  }
  return runs;
}

export function parseOpeningHours(raw: string): OpeningHours | null {
  const text = raw.trim();
  if (!text) return null;
  if (/^24\s*\/\s*7$/.test(text)) return { always: true };
  // A comma between a time and a day starts another rule, like ";":
  // "Mo-Fr 08:00-17:00, Sa 08:00-12:00".
  const parts = text
    .replace(/(\d)\s*,\s*(?=[A-Z])/g, "$1;")
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean);
  const rules: HoursRule[] = [];
  for (const part of parts) {
    const match = /^(?:(\S+)\s+)?(.+)$/.exec(part);
    if (!match) return null;
    const [, first, rest = ""] = match;
    let daySpec: string | undefined = first;
    let timeSpec = rest;
    // "Mo-Fr" alone, or times alone ("06:30-21:00").
    if (daySpec && !DAYS.test(daySpec)) {
      timeSpec = `${daySpec} ${rest}`;
      daySpec = undefined;
    } else if (!daySpec && DAYS.test(rest)) {
      return null;
    }
    const days = daySpec ? dayRuns(daySpec) : null;
    const closed = /^(off|closed)$/i.test(timeSpec.trim());
    const times = closed ? null : timeRuns(timeSpec.replace(/\s+/g, ""));
    if (!closed && !times) return null;
    rules.push({ days, times });
  }
  return rules.length ? { always: false, rules } : null;
}

/** "08:00" as "8:00"; "24:00" stays. */
export function shortTime(time: string) {
  return time.replace(/^0(\d)/, "$1");
}

/** A day run covering the whole week reads as "every day". */
export function isEveryDay(days: DayRun[] | null) {
  return (
    days === null || days.some((run) => run.from === "Mo" && run.to === "Su")
  );
}

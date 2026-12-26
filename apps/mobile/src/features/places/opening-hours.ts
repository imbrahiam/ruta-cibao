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

const DAY_MINUTES = 24 * 60;
const WEEK_MINUTES = 7 * DAY_MINUTES;
/** Santo Domingo keeps UTC-4 all year: no daylight saving. */
const SANTO_DOMINGO_OFFSET = -4 * 60;

/** "08:30" as minutes since midnight; "24:00" is 1440. */
function minutesOf(time: string) {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function timeOf(minutes: number) {
  const hours = Math.floor(minutes / 60);
  return `${String(hours).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** The weekday (0 is Monday) and the minute of the day in Santo Domingo. */
export function localClock(now: Date) {
  const local = new Date(now.getTime() + SANTO_DOMINGO_OFFSET * 60_000);
  return {
    day: (local.getUTCDay() + 6) % 7,
    minute: local.getUTCHours() * 60 + local.getUTCMinutes(),
  };
}

/**
 * A moment whose Santo Domingo clock reads `time` ("14:00"), for the app's
 * time formatter, which writes times in that zone ("2:00 p. m.").
 */
export function wallTime(time: string) {
  return new Date(
    Date.UTC(2000, 0, 3, 0, minutesOf(time) - SANTO_DOMINGO_OFFSET),
  );
}

function weekdaysOf(days: DayRun[] | null): number[] {
  if (!days) return [0, 1, 2, 3, 4, 5, 6];
  const out = new Set<number>();
  for (const run of days) {
    const to = WEEKDAYS.indexOf(run.to);
    // "Fr-Mo" wraps over the weekend.
    for (let day = WEEKDAYS.indexOf(run.from); ; day = (day + 1) % 7) {
      out.add(day);
      if (day === to) break;
    }
  }
  return [...out];
}

/**
 * Each weekday's time runs, Monday first. A later rule replaces what an
 * earlier one said for the days it names (OSM's reading: "Mo-Sa 08:00-18:00;
 * Sa 08:00-12:00"); a day no rule names is closed (an empty list).
 */
export function weekSchedule(hours: OpeningHours): TimeRun[][] {
  if (hours.always) {
    return WEEKDAYS.map(() => [{ from: "00:00", to: "24:00" }]);
  }
  const week = WEEKDAYS.map((): TimeRun[] => []);
  for (const rule of hours.rules) {
    for (const day of weekdaysOf(rule.days)) week[day] = rule.times ?? [];
  }
  return week;
}

type Span = { start: number; end: number };

/**
 * The open stretches of a week in minutes from Monday 00:00, merged where
 * they touch. A run that ends at or before its start goes past midnight
 * ("17:00-01:00"), so a span may end after the week does.
 */
function weekSpans(week: TimeRun[][]): Span[] {
  const spans = week
    .flatMap((runs, day) =>
      runs.map((run) => {
        const from = minutesOf(run.from);
        const to = minutesOf(run.to);
        const start = day * DAY_MINUTES + from;
        return {
          start,
          end: start + (to > from ? to - from : to + DAY_MINUTES - from),
        };
      }),
    )
    .sort((a, b) => a.start - b.start);
  const merged: Span[] = [];
  for (const span of spans) {
    const last = merged[merged.length - 1];
    if (last && span.start <= last.end) last.end = Math.max(last.end, span.end);
    else merged.push({ ...span });
  }
  // Sunday night running into Monday morning is one stretch.
  const first = merged[0];
  const last = merged[merged.length - 1];
  if (
    first &&
    last &&
    first !== last &&
    last.end >= first.start + WEEK_MINUTES
  ) {
    merged.pop();
    first.start = last.start - WEEK_MINUTES;
    first.end = Math.max(first.end, last.end - WEEK_MINUTES);
  }
  return merged;
}

/** When the next change comes: its weekday, its time ("18:00"), and in how many days (0 is today). */
export type HoursChange = { day: number; time: string; inDays: number };

export type HoursStatus =
  | { state: "always" }
  | { state: "open" | "closed"; next: HoursChange | null };

/**
 * Open or closed at `now` in Santo Domingo, and when that changes: the
 * closing time of the stretch it is in, or the opening of the next one.
 * Closed with no next change: no day has hours.
 */
export function hoursStatus(hours: OpeningHours, now: Date): HoursStatus {
  if (hours.always) return { state: "always" };
  const spans = weekSpans(weekSchedule(hours));
  if (spans.some((span) => span.end - span.start >= WEEK_MINUTES)) {
    return { state: "always" };
  }
  const clock = localClock(now);
  const at = clock.day * DAY_MINUTES + clock.minute;
  // Last week's late night, this week, and next week's first opening.
  const around = [-WEEK_MINUTES, 0, WEEK_MINUTES].flatMap((shift) =>
    spans.map((span) => ({ start: span.start + shift, end: span.end + shift })),
  );
  const change = (minute: number): HoursChange => {
    const day = Math.floor(minute / DAY_MINUTES);
    return {
      day: ((day % 7) + 7) % 7,
      time: timeOf(minute - day * DAY_MINUTES),
      inDays: day - clock.day,
    };
  };
  const current = around.find((span) => span.start <= at && at < span.end);
  if (current) return { state: "open", next: change(current.end) };
  const upcoming = around
    .filter((span) => span.start > at)
    .sort((a, b) => a.start - b.start)[0];
  return { state: "closed", next: upcoming ? change(upcoming.start) : null };
}

/** The days (0 is Monday) that share one set of time runs. */
export type ScheduleRow = { days: number[]; times: TimeRun[] };

/**
 * One row per distinct schedule, in the order of its first day. Closed days
 * have no row: the week strip shows them.
 */
export function scheduleRows(week: TimeRun[][]): ScheduleRow[] {
  const rows = new Map<string, ScheduleRow>();
  week.forEach((times, day) => {
    if (!times.length) return;
    const key = times.map((run) => `${run.from}-${run.to}`).join(",");
    const row = rows.get(key);
    if (row) row.days.push(day);
    else rows.set(key, { days: [day], times });
  });
  return [...rows.values()];
}

/**
 * Weekdays as runs to say: three or more in a row are one run ("lun a vie");
 * two in a row stay two days ("sáb y dom").
 */
export function dayRunsOf(days: number[]): DayRun[] {
  const runs: DayRun[] = [];
  const sorted = [...days].sort((a, b) => a - b);
  for (let i = 0; i < sorted.length; ) {
    let j = i;
    while (sorted[j + 1] === (sorted[j] ?? 0) + 1) j++;
    const from = WEEKDAYS[sorted[i] ?? 0] ?? "Mo";
    const to = WEEKDAYS[sorted[j] ?? 0] ?? "Mo";
    if (j - i >= 2) runs.push({ from, to });
    else
      for (let k = i; k <= j; k++) {
        const day = WEEKDAYS[sorted[k] ?? 0] ?? "Mo";
        runs.push({ from: day, to: day });
      }
    i = j + 1;
  }
  return runs;
}

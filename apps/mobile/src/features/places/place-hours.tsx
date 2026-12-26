import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useFormatter, useNow, useTranslations } from "use-intl";
import { Icon } from "@/ui/icon";
import { ROW_GAP, Row, RowTile } from "@/ui/list";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { CONTROL_CAP, radius, space, useLargeText, useTheme } from "@/ui/theme";
import {
  type DayRun,
  dayRunsOf,
  type HoursStatus,
  hoursStatus,
  isEveryDay,
  localClock,
  type OpeningHours,
  parseOpeningHours,
  type ScheduleRow,
  scheduleRows,
  shortTime,
  type TimeRun,
  WEEKDAYS,
  wallTime,
  weekSchedule,
} from "./opening-hours";

const CLOCK = { hour: "numeric", minute: "2-digit" } as const;

/** More schedule rows than this and the block opens folded. */
const FOLD_ROWS = 2;

/** The words every part of the block shares: days, lists and runs. */
function useHoursWords() {
  const t = useTranslations("place");
  const list = (items: string[]) =>
    items.length > 1
      ? t("hoursList", {
          items: items.slice(0, -1).join(", "),
          last: items[items.length - 1] ?? "",
        })
      : (items[0] ?? "");
  const day = (run: DayRun) =>
    run.from === run.to
      ? t("hoursDay", { day: run.from })
      : t("hoursRun", {
          from: t("hoursDay", { day: run.from }),
          to: t("hoursDay", { day: run.to }),
        });
  const days = (runs: DayRun[] | null) =>
    isEveryDay(runs) ? t("hoursEveryDay") : list((runs ?? []).map(day));
  const capital = (text: string) =>
    text.charAt(0).toLocaleUpperCase("es") + text.slice(1);
  return { t, list, days, capital };
}

/**
 * The hours as a person says them: "Lun a vie, 8:00 a 12:00 y 14:00 a 18:00",
 * one line per rule. Text that is not in OpenStreetMap's form is said as
 * written.
 */
function useHoursSentence() {
  const { t, list, days, capital } = useHoursWords();
  return (hours: OpeningHours) => {
    if (hours.always) return t("hoursAlways");
    return hours.rules
      .map((rule) =>
        capital(
          t("hoursRule", {
            days: days(rule.days),
            times: rule.times
              ? list(
                  rule.times.map((run) =>
                    t("hoursRun", {
                      from: shortTime(run.from),
                      to: shortTime(run.to),
                    }),
                  ),
                )
              : t("hoursClosed"),
          }),
        ),
      )
      .join("\n");
  };
}

/** Times as the rest of the app writes them ("2:00 p. m."), ranges and changes. */
function useClockWords() {
  const t = useTranslations("place");
  const format = useFormatter();
  // The 12-hour clock Dominicans say ("2:00 p. m."), whatever the device's
  // own setting: hours are read the way the owner posted them on the door.
  const clock = (time: string) =>
    format
      .dateTime(wallTime(time), { ...CLOCK, hour12: true })
      // The narrow space before "p. m." nearly vanishes beside tabular
      // figures; a plain no-break space keeps the time readable and whole.
      .replace(/\u202f/g, "\u00a0");
  /** "2:00 a 6:00 p. m.": the day period once when both ends share it. */
  const range = (run: TimeRun) => {
    if (run.from === "00:00" && run.to === "24:00") return t("hoursAllDay");
    let from = clock(run.from);
    const to = clock(run.to);
    const period = /\D+$/.exec(from)?.[0];
    if (period && to.endsWith(period)) from = from.slice(0, -period.length);
    return t("hoursRun", { from, to });
  };
  const at = (time: string) => {
    const text = clock(time);
    return t("hoursAt", { one: /^1\D/.test(text) ? "yes" : "no", time: text });
  };
  /** "Cierra a las 6:00 p. m.", "Abre mañana a las 8:00 a. m.". */
  const change = (status: HoursStatus) => {
    if (status.state === "always" || !status.next) return null;
    const { next } = status;
    const day = t("hoursDayName", { day: WEEKDAYS[next.day] ?? "Mo" });
    if (status.state === "open") {
      return next.inDays <= 1
        ? t("hoursCloses", { at: at(next.time) })
        : t("hoursClosesOn", { day, at: at(next.time) });
    }
    if (next.inDays === 0) return t("hoursOpens", { at: at(next.time) });
    if (next.inDays === 1) {
      return t("hoursOpensTomorrow", { at: at(next.time) });
    }
    return t("hoursOpensOn", { day, at: at(next.time) });
  };
  return { range, change };
}

/**
 * A place's hours inside its `RowGroup`. Hours in OpenStreetMap's form show
 * where the place stands now ("Abierto", and when that changes, in Santo
 * Domingo), a strip of the week's days and one row per distinct schedule;
 * more than two rows fold behind the header. `compact` (the map sheet) keeps
 * the status alone. Free text stays one row, as written. A screen reader
 * hears one sentence: the status, the next change, then the schedule.
 */
export function PlaceHours({
  raw,
  compact = false,
}: {
  raw: string;
  compact?: boolean;
}) {
  const hours = parseOpeningHours(raw);
  const t = useTranslations("place");
  if (!hours) {
    return (
      <Row
        icon="clock"
        title={t("hours")}
        subtitle={raw}
        subtitleLines={6}
        testID="place-hours"
      />
    );
  }
  return <HoursBlock hours={hours} compact={compact} />;
}

function HoursBlock({
  hours,
  compact,
}: {
  hours: OpeningHours;
  compact: boolean;
}) {
  const { t } = useHoursWords();
  const sentence = useHoursSentence();
  const { change } = useClockWords();
  const { colors } = useTheme();
  // Ticks each minute, so "Abierto" turns to "Cerrado" while the page is open.
  const now = useNow({ updateInterval: 60_000 });
  const [open, setOpen] = useState(false);

  const status = hoursStatus(hours, now);
  const week = weekSchedule(hours);
  const rows = scheduleRows(week);
  const today = localClock(now).day;
  const next = change(status);
  const label =
    status.state === "always"
      ? t("hoursOpenAllDay")
      : t(status.state === "open" ? "hoursOpenNow" : "hoursClosedNow");
  const spoken = [
    next
      ? `${label}, ${next.charAt(0).toLocaleLowerCase("es")}${next.slice(1)}`
      : label,
    status.state === "always" ? null : sentence(hours).split("\n").join(". "),
  ]
    .filter(Boolean)
    // "a. m." already ends a sentence.
    .map((part) => part?.replace(/\.$/, ""))
    .join(". ");

  // Always open needs no week: the status says it all.
  const detailed = !compact && status.state !== "always";
  const foldable = detailed && rows.length > FOLD_ROWS;
  const showRows = detailed && (!foldable || open);

  const header = (
    <View style={styles.header}>
      <RowTile icon="clock" />
      <View style={styles.headerText}>
        <Text variant="bodyStrong">{t("hours")}</Text>
        <View style={styles.status}>
          <StatusTag
            label={label}
            tone={status.state === "closed" ? "neutral" : "success"}
          />
          {next ? (
            <Text
              variant="callout"
              tone="secondary"
              // Beside the tag when it fits, else on its own line under it.
              numberOfLines={2}
              style={styles.next}
            >
              {next}
            </Text>
          ) : null}
        </View>
      </View>
      {foldable ? (
        <Icon
          name={open ? "chevronUp" : "chevronDown"}
          size={18}
          color="textTertiary"
          weight="semibold"
        />
      ) : null}
    </View>
  );

  const details = detailed ? (
    <View
      style={styles.details}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <WeekStrip week={week} today={today} />
      {showRows ? (
        <View style={styles.rows}>
          {rows.map((row) => (
            <ScheduleLine
              key={row.days.join()}
              row={row}
              today={row.days.includes(today)}
            />
          ))}
        </View>
      ) : null}
    </View>
  ) : null;

  if (foldable) {
    return (
      <View testID="place-hours">
        <Pressable
          onPress={() => setOpen(!open)}
          accessibilityRole="button"
          accessibilityLabel={spoken}
          accessibilityHint={t(open ? "hoursHideWeek" : "hoursShowWeek")}
          accessibilityState={{ expanded: open }}
          testID="place-hours-toggle"
          style={({ pressed }) => ({
            backgroundColor: pressed ? colors.paper3 : "transparent",
          })}
        >
          {header}
        </Pressable>
        {details}
      </View>
    );
  }
  return (
    <View accessible accessibilityLabel={spoken} testID="place-hours">
      {header}
      {details}
    </View>
  );
}

/**
 * The seven days in equal cells: open days in ink on a soft cell, closed days
 * quiet with no fill, today ringed in the accent.
 */
function WeekStrip({ week, today }: { week: TimeRun[][]; today: number }) {
  const t = useTranslations("place");
  const { colors } = useTheme();
  return (
    <View style={styles.strip}>
      {WEEKDAYS.map((day, index) => {
        const isOpen = (week[index]?.length ?? 0) > 0;
        const name = t("hoursDayName", { day });
        return (
          <View
            key={day}
            accessibilityLabel={
              index === today ? t("hoursToday", { day: name }) : name
            }
            style={[
              styles.cell,
              isOpen && { backgroundColor: colors.paper3 },
              index === today && { borderColor: colors.accentInk },
            ]}
          >
            <Text
              variant="bodyStrong"
              tone={isOpen ? "primary" : "tertiary"}
              weight={isOpen ? "600" : "400"}
              maxFontSizeMultiplier={CONTROL_CAP}
            >
              {t("hoursInitial", { day })}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/**
 * One schedule: its days on the left, its time ranges on the right, one per
 * line, never wrapped (they shrink first). Today's row is in ink. At a large
 * text size the times go under the days.
 */
function ScheduleLine({ row, today }: { row: ScheduleRow; today: boolean }) {
  const { days, capital } = useHoursWords();
  const { range } = useClockWords();
  const large = useLargeText();
  const tone = today ? "primary" : "secondary";
  const weight = today ? "600" : "400";
  return (
    <View style={large ? styles.lineStacked : styles.line}>
      <Text
        variant="body"
        tone={tone}
        weight={weight}
        numberOfLines={1}
        style={styles.lineDays}
      >
        {capital(days(row.days.length === 7 ? null : dayRunsOf(row.days)))}
      </Text>
      <View style={large ? styles.timesStacked : styles.times}>
        {row.times.map((run) => (
          <Text
            key={`${run.from}-${run.to}`}
            variant="body"
            tone={tone}
            weight={weight}
            tabular
            numberOfLines={1}
            adjustsFontSizeToFit
            // 16 down to 14 pt, never smaller.
            minimumFontScale={0.875}
            align={large ? "left" : "right"}
          >
            {range(run)}
          </Text>
        ))}
      </View>
    </View>
  );
}

const STRIP_GAP = space.xs + 2;

const styles = StyleSheet.create({
  // Row's own metrics, so the tile and title line up with the rows around.
  header: {
    minHeight: 56,
    paddingHorizontal: space.md,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: ROW_GAP,
  },
  headerText: { flex: 1, gap: space.xs },
  status: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: space.sm,
    rowGap: space.xs,
  },
  next: { flexShrink: 1 },
  details: {
    paddingHorizontal: space.md,
    paddingBottom: space.md,
    gap: 12,
  },
  strip: { flexDirection: "row", gap: STRIP_GAP },
  /** The 2 pt edge is always there (clear but on today), so today never moves. */
  cell: {
    flex: 1,
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "transparent",
    borderRadius: radius.sm,
    borderCurve: "continuous",
  },
  rows: { gap: space.sm },
  line: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: space.md,
  },
  lineStacked: { gap: space.xxs },
  lineDays: { flexShrink: 1 },
  times: { flexShrink: 1, alignItems: "flex-end", gap: space.xxs },
  timesStacked: { gap: space.xxs },
});

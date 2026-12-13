import { type ReactNode, useEffect, useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Icon, type IconName } from "./icon";
import { haptic } from "./pressable";
import { type BadgeTone, StatusTag } from "./tags";
import { Text } from "./text";
import { badgeColors, radius, raised, space, useTheme } from "./theme";

export type RowProps = {
  title: string;
  subtitle?: string;
  /** The current value, quiet, before the chevron. */
  value?: string;
  /** A value that reads as a chip (a status, a count's word), instead of plain text. */
  chip?: { label: string; tone?: BadgeTone; icon?: IconName };
  /** A count in a pine pill (unread, pending). Hidden at zero. */
  badge?: number;
  icon?: IconName;
  /** A colour of its own for the glyph (a kind's tone): its soft wash behind, its ink on the glyph. */
  tone?: string;
  onPress?: () => void;
  destructive?: boolean;
  /** Where it leads; default is on whenever the row is pressable. */
  chevron?: boolean;
  /** A trailing control (switch) instead of the chevron. */
  accessory?: ReactNode;
  accessibilityHint?: string;
  selected?: boolean;
  testID?: string;
};

/**
 * One line of a group: a glyph on a soft tile, a semibold title, an optional
 * value or chip and where it leads. A pressed row tints to `paper3`.
 */
export function Row({
  title,
  subtitle,
  value,
  chip,
  badge,
  icon,
  tone,
  onPress,
  destructive,
  chevron,
  accessory,
  accessibilityHint,
  selected,
  testID,
}: RowProps) {
  const { colors, scheme } = useTheme();
  const showChevron = chevron ?? (!!onPress && !destructive);
  const look = tone ? badgeColors(tone, scheme) : null;

  const body = (
    <View style={styles.row}>
      {icon ? (
        <View
          style={[
            styles.tile,
            {
              backgroundColor: destructive
                ? colors.dangerSoft
                : (look?.wash ?? colors.paper3),
            },
          ]}
        >
          <Icon
            name={icon}
            size={20}
            color={destructive ? colors.danger : (look?.ink ?? colors.text)}
            weight="semibold"
          />
        </View>
      ) : null}
      <View style={styles.rowText}>
        <Text variant="bodyStrong" tone={destructive ? "danger" : "primary"}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="callout" tone="secondary" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {badge && badge > 0 ? (
        <View style={[styles.badge, { backgroundColor: colors.accent }]}>
          <Text tabular weight="600" style={{ color: colors.onAccent }}>
            {badge > 99 ? "99+" : badge}
          </Text>
        </View>
      ) : null}
      {chip ? (
        <StatusTag
          label={chip.label}
          tone={chip.tone}
          icon={chip.icon}
          style={styles.chip}
        />
      ) : value ? (
        <Text
          variant="callout"
          tone="secondary"
          numberOfLines={1}
          style={styles.value}
        >
          {value}
        </Text>
      ) : null}
      {accessory ??
        (showChevron ? (
          <Icon name="chevronRight" size={18} color="textTertiary" />
        ) : null)}
    </View>
  );

  if (!onPress) {
    // A row with a control (a switch) must not be one accessibility element,
    // or VoiceOver reads the label and can never reach the switch inside it.
    if (accessory) return <View testID={testID}>{body}</View>;
    return (
      <View
        accessible
        accessibilityLabel={[title, subtitle, chip?.label ?? value]
          .filter(Boolean)
          .join(", ")}
        testID={testID}
      >
        {body}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={[title, subtitle, chip?.label ?? value]
        .filter(Boolean)
        .join(", ")}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => ({
        backgroundColor: pressed ? colors.paper3 : "transparent",
      })}
    >
      {body}
    </Pressable>
  );
}

/**
 * Rows that belong together, on one white card with no rule between them.
 * `fill` swaps the card for the quiet grey (`paper3`) in light, where the
 * group sits on a card or a sheet and a white one would not stand out.
 */
export function RowGroup({
  children,
  fill = "card",
}: {
  children: ReactNode;
  fill?: "card" | "paper3";
}) {
  const { colors, scheme } = useTheme();
  const soft = fill === "paper3" && scheme === "light";
  return (
    <View
      style={[
        styles.group,
        !soft && raised(scheme),
        { backgroundColor: soft ? colors.paper3 : colors.card },
      ]}
    >
      {children}
    </View>
  );
}

type ListSectionProps = {
  title?: string;
  footer?: string;
  children: ReactNode;
};

/** A titled `RowGroup` with an optional footnote. */
export function ListSection({ title, footer, children }: ListSectionProps) {
  return (
    <View style={styles.section}>
      {title ? (
        <Text variant="title" accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      <RowGroup>{children}</RowGroup>
      {footer ? (
        <Text variant="callout" tone="secondary">
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

/** A group's title in a feed: 32 above to open a gap, 12 below. Left on the gutter. */
export function GroupHeader({
  title,
  first = false,
  trailing,
}: {
  title: string;
  /** The first group under a header needs less room above. */
  first?: boolean;
  /** A tag or count that sits right after the title. */
  trailing?: ReactNode;
}) {
  const spacing = {
    paddingTop: first ? space.sm : space.xl,
    paddingBottom: 12,
  };
  const heading = (
    <Text variant="title" accessibilityRole="header">
      {title}
    </Text>
  );
  if (!trailing) return <View style={spacing}>{heading}</View>;
  return (
    <View style={[styles.groupHeader, spacing]}>
      {heading}
      {trailing}
    </View>
  );
}

/**
 * A feed row's title, two lines at most. Android measures a title that
 * nearly fills the line (bold, negative letter spacing) as two lines before it
 * lays it out as one, and the row keeps the blank second line's height. The
 * drawn layout is the truth: once it says one line, the text is told so and
 * measures again at one. Keyed by the title, so a new title starts at two.
 */
function RowTitle({ children }: { children: string }) {
  const { fontScale } = useWindowDimensions();
  const [single, setSingle] = useState(false);
  const [width, setWidth] = useState(0);
  // A new width or text size may need the second line again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: width and fontScale are the triggers
  useEffect(() => setSingle(false), [width, fontScale]);
  return (
    <Text
      variant="bodyStrong"
      numberOfLines={single ? 1 : 2}
      onLayout={(event) => setWidth(Math.round(event.nativeEvent.layout.width))}
      onTextLayout={
        Platform.OS === "android"
          ? (event) => setSingle(event.nativeEvent.lines.length === 1)
          : undefined
      }
    >
      {children}
    </Text>
  );
}

type ActivityRowProps = {
  title: string;
  /** Up to two lines of grey meta (place, author, when). */
  meta?: string;
  /** A 48 pt avatar or glyph tile. */
  leading: ReactNode;
  /** The right edge: a figure (`Text strike` when superseded), or a `StatusTag` and a time. */
  trailing?: ReactNode;
  /** A soft box under the row, in line with its text (the team's note, a notice). */
  note?: ReactNode;
  /** The box in the warning tint instead of grey. */
  noteWarning?: boolean;
  /** Rests on a soft pine fill that reaches past the gutter (an unread entry). */
  highlighted?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  testID?: string;
};

/**
 * One entry of a feed or history: a 48 pt leading avatar or glyph, a semibold
 * title, grey meta, and a trailing block on the right edge. No rule under it;
 * the list gets its structure from `GroupHeader`s.
 */
export function ActivityRow({
  title,
  meta,
  leading,
  trailing,
  note,
  noteWarning,
  highlighted,
  onPress,
  accessibilityLabel,
  testID,
}: ActivityRowProps) {
  const { colors } = useTheme();
  const body = (
    <View style={styles.activity}>
      {leading}
      <View style={styles.rowText}>
        <RowTitle key={title}>{title}</RowTitle>
        {meta ? (
          <Text variant="callout" tone="secondary" numberOfLines={2}>
            {meta}
          </Text>
        ) : null}
      </View>
      {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
    </View>
  );
  const row = onPress ? (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={
        accessibilityLabel ?? [title, meta].filter(Boolean).join(", ")
      }
      style={({ pressed }) => ({
        backgroundColor: pressed ? colors.paper3 : "transparent",
        borderRadius: radius.option,
      })}
    >
      {body}
    </Pressable>
  ) : (
    <View
      accessible={!!accessibilityLabel}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    >
      {body}
    </View>
  );
  if (!note && !highlighted) return row;
  return (
    <View
      style={
        highlighted
          ? [styles.highlighted, { backgroundColor: colors.brandSoft }]
          : null
      }
    >
      {row}
      {note ? (
        <View
          style={[
            styles.note,
            {
              backgroundColor: noteWarning ? colors.warningSoft : colors.paper3,
            },
          ]}
        >
          {note}
        </View>
      ) : null}
    </View>
  );
}

type OptionRowProps = {
  icon?: IconName;
  /** A tone (`#RRGGBB`, e.g. a `PIN_TONES` value) for the glyph and its tile. */
  tone?: string;
  label: string;
  /** One line under the label. */
  detail?: string;
  selected: boolean;
  onPress: () => void;
  testID?: string;
};

/**
 * One answer of a "pick one" list (a report reason, a status): a glyph on a
 * 40 tile, the label, an optional line of detail and a radio on the right.
 * The pick is outlined in pine ink on the soft pine fill and its radio fills
 * with a check, so it reads without colour alone.
 */
export function OptionRow({
  icon,
  tone,
  label,
  detail,
  selected,
  onPress,
  testID,
}: OptionRowProps) {
  const { colors, scheme } = useTheme();
  const look = tone ? badgeColors(tone, scheme) : null;
  return (
    <Pressable
      testID={testID}
      onPress={() => {
        void haptic("selection");
        onPress();
      }}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      style={({ pressed }) => [
        styles.option,
        {
          borderColor: selected ? colors.accentInk : "transparent",
          backgroundColor: selected
            ? colors.brandSoft
            : pressed
              ? colors.paper3
              : "transparent",
        },
      ]}
    >
      {icon ? (
        <View
          style={[
            styles.tile,
            { backgroundColor: look?.wash ?? colors.paper3 },
          ]}
        >
          <Icon
            name={icon}
            size={20}
            color={look?.ink ?? colors.text}
            weight="semibold"
          />
        </View>
      ) : null}
      <View style={styles.rowText}>
        <Text variant="bodyStrong">{label}</Text>
        {detail ? (
          <Text variant="callout" tone="secondary">
            {detail}
          </Text>
        ) : null}
      </View>
      <View
        style={[
          styles.radio,
          selected
            ? {
                backgroundColor: colors.accentInk,
                borderColor: colors.accentInk,
              }
            : { borderColor: colors.fieldBorder },
        ]}
      >
        {selected ? (
          <Icon
            name="check"
            size={14}
            color={colors.background}
            weight="semibold"
          />
        ) : null}
      </View>
    </Pressable>
  );
}

/** The older names for `Row`. */
export const ListRow = Row;
export type ListRowProps = RowProps;

const styles = StyleSheet.create({
  groupHeader: { flexDirection: "row", alignItems: "center", gap: space.sm },
  section: { gap: space.sm + 4 },
  group: {
    borderRadius: radius.card,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  row: {
    minHeight: 56,
    paddingHorizontal: space.md,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  tile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  rowText: { flex: 1, gap: 2 },
  option: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 2,
    borderRadius: radius.option,
    borderCurve: "continuous",
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  value: { maxWidth: "45%" },
  chip: { alignSelf: "center" },
  badge: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: 8,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  activity: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: space.md,
  },
  trailing: { alignItems: "flex-end", gap: space.xs },
  highlighted: {
    marginHorizontal: -(space.sm + 4),
    paddingHorizontal: space.sm + 4,
    borderRadius: radius.card,
    borderCurve: "continuous",
  },
  /** Under the row's text: the 48 pt leading plus the 14 gap. */
  note: {
    gap: space.sm,
    marginLeft: 48 + 14,
    marginBottom: space.sm,
    padding: space.md - 4,
    borderRadius: radius.option,
    borderCurve: "continuous",
  },
});

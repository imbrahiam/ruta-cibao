import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  useWindowDimensions,
  View,
} from "react-native";
import { GlyphDisc } from "./category-badge";
import { type Fact, Facts } from "./facts";
import { Icon, type IconName } from "./icon";
import { haptic } from "./pressable";
import { type BadgeTone, StatusTag } from "./tags";
import { Text } from "./text";
import { badgeColors, radius, raised, space, useTheme } from "./theme";

/** The leading tile of a `Row` and an `OptionRow` (and a section's glyph disc). */
export const ROW_TILE = 40;
/** The leading avatar or glyph of an `ActivityRow`. */
export const ACTIVITY_LEAD = 48;
/** Between a row's leading tile and its text. */
export const ROW_GAP = 14;

export type RowProps = {
  title: string;
  subtitle?: string;
  /** Lines the subtitle may take before it is cut (2 by default; a summary to read in full needs more). */
  subtitleLines?: number;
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
  /** A trailing control instead of the chevron. */
  accessory?: ReactNode;
  /**
   * An on/off setting: a switch on the right, and the whole row toggles it.
   * The row is one element to a screen reader (role switch, `checked`).
   */
  toggle?: { value: boolean; onChange: (value: boolean) => void };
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
  subtitleLines = 2,
  value,
  chip,
  badge,
  icon,
  tone,
  onPress,
  destructive,
  chevron,
  accessory: accessoryProp,
  toggle,
  accessibilityHint,
  selected,
  testID,
}: RowProps) {
  const { colors, scheme } = useTheme();
  const showChevron = chevron ?? (!!onPress && !destructive);
  const accessory = toggle ? (
    <Switch
      value={toggle.value}
      onValueChange={toggle.onChange}
      trackColor={{ true: colors.accent }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  ) : (
    accessoryProp
  );
  const look = tone ? badgeColors(tone, scheme) : null;

  const body = (
    <View style={styles.row}>
      {icon ? (
        <RowTile
          icon={icon}
          fill={destructive ? colors.dangerSoft : look?.wash}
          ink={destructive ? colors.danger : look?.ink}
        />
      ) : null}
      <View style={styles.rowText}>
        <Text variant="bodyStrong" tone={destructive ? "danger" : "primary"}>
          {title}
        </Text>
        {subtitle ? (
          <Text
            variant="callout"
            tone="secondary"
            numberOfLines={subtitleLines}
          >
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

  if (toggle) {
    return (
      <Pressable
        testID={testID}
        onPress={() => toggle.onChange(!toggle.value)}
        accessibilityRole="switch"
        accessibilityState={{ checked: toggle.value }}
        accessibilityLabel={title}
        accessibilityHint={accessibilityHint ?? subtitle}
        style={({ pressed }) => ({
          backgroundColor: pressed ? colors.paper3 : "transparent",
        })}
      >
        {body}
      </Pressable>
    );
  }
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
 * A row's leading glyph on its 40 pt soft tile, for a block that lays out
 * its own row (the place's hours) and must line up with the `Row`s around it.
 */
export function RowTile({
  icon,
  fill,
  ink,
}: {
  icon: IconName;
  fill?: string;
  ink?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.tile, { backgroundColor: fill ?? colors.paper3 }]}>
      <Icon
        name={icon}
        size={20}
        color={ink ?? colors.text}
        weight="semibold"
      />
    </View>
  );
}

/** Set by `RowGroup`: an `ActivityRow` inside it insets itself from the card's edge. */
const InGroup = createContext(false);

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
      <InGroup.Provider value={true}>{children}</InGroup.Provider>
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

/**
 * The one section title of the app: 32 above to open a gap (8 for the first
 * under a header), 12 below, the `title` variant as a header. An optional
 * glyph sits on a 40 disc in the section's colour; `onPress` makes the title
 * lead somewhere, with a chevron. It has no side padding: put it in the
 * padded column (or pass `inset` on an edge-to-edge list).
 */
export function GroupHeader({
  title,
  first = false,
  trailing,
  icon,
  tone,
  onPress,
  inset = false,
  testID,
}: {
  title: string;
  /** The first group under a header needs less room above. */
  first?: boolean;
  /** A tag or count that sits right after the title. */
  trailing?: ReactNode;
  /** The section's glyph, on a soft 40 disc. */
  icon?: IconName;
  /** The section's colour as a hex (folds onto the pin tones); without one the disc is neutral. */
  tone?: string;
  onPress?: () => void;
  /** Adds the page gutter on both sides, for a header in an edge-to-edge list. */
  inset?: boolean;
  testID?: string;
}) {
  const spacing = {
    paddingTop: first ? space.sm : space.xl,
    paddingBottom: 12,
  };
  const heading = (
    <Text
      variant="title"
      accessibilityRole="header"
      numberOfLines={onPress ? 1 : undefined}
      style={styles.groupTitle}
    >
      {title}
    </Text>
  );
  const row =
    icon || trailing || onPress ? (
      <View style={styles.groupHeader}>
        {icon ? <GlyphDisc icon={icon} size={ROW_TILE} tone={tone} /> : null}
        {heading}
        {trailing}
        {onPress ? (
          <Icon
            name="chevronRight"
            size={18}
            color="textTertiary"
            weight="semibold"
          />
        ) : null}
      </View>
    ) : (
      heading
    );
  const outer = [spacing, inset && styles.groupInset];
  if (!onPress) {
    return (
      <View style={outer} testID={testID}>
        {row}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [outer, pressed && styles.groupPressed]}
    >
      {row}
    </Pressable>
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
  /** Facts, each with its glyph (a town, a time), on their own run under `meta`. */
  facts?: readonly Fact[];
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
  /**
   * 16 from a card's edge. On by default inside a `RowGroup`; pass it for a
   * row in a virtualised list drawn as slices of one card.
   */
  inset?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  /** What a press does, when the title alone does not say (opens the place). */
  accessibilityHint?: string;
  /** The row opens and closes something under it: read out as expanded or collapsed. */
  expanded?: boolean;
  /** Extra actions for a screen reader (mark as read), next to the press. */
  accessibilityActions?: ReadonlyArray<{ name: string; label: string }>;
  onAccessibilityAction?: (name: string) => void;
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
  facts,
  leading,
  trailing,
  note,
  noteWarning,
  highlighted,
  inset: insetProp,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  expanded,
  accessibilityActions,
  onAccessibilityAction,
  testID,
}: ActivityRowProps) {
  const { colors } = useTheme();
  const inGroup = useContext(InGroup);
  const inset = insetProp ?? inGroup;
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
        {facts?.length ? <Facts facts={facts} tone="secondary" /> : null}
      </View>
      {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
    </View>
  );
  const row = onPress ? (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      accessibilityActions={accessibilityActions}
      onAccessibilityAction={
        onAccessibilityAction
          ? (event) => onAccessibilityAction(event.nativeEvent.actionName)
          : undefined
      }
      accessibilityLabel={
        accessibilityLabel ??
        [title, meta, ...(facts ?? []).map((fact) => fact.text)]
          .filter(Boolean)
          .join(", ")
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
  if (!note && !highlighted)
    return inset ? <View style={styles.inset}>{row}</View> : row;
  const block = (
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
  return inset ? <View style={styles.inset}>{block}</View> : block;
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
      <RadioMark selected={selected} />
    </Pressable>
  );
}

/** The radio of a "pick one" choice: an empty ring, or filled pine ink with a check. */
export function RadioMark({ selected }: { selected: boolean }) {
  const { colors } = useTheme();
  return (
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
  );
}

/** The older names for `Row`. */
export const ListRow = Row;
export type ListRowProps = RowProps;

const styles = StyleSheet.create({
  groupHeader: { flexDirection: "row", alignItems: "center", gap: space.sm },
  groupTitle: { flexShrink: 1 },
  groupInset: { paddingHorizontal: space.gutter },
  groupPressed: { opacity: 0.72 },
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
    gap: ROW_GAP,
  },
  tile: {
    width: ROW_TILE,
    height: ROW_TILE,
    borderRadius: radius.field,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  rowText: { flex: 1, gap: 2 },
  option: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: ROW_GAP,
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
    gap: ROW_GAP,
    paddingVertical: space.md,
  },
  trailing: { alignItems: "flex-end", gap: space.xs },
  inset: { paddingHorizontal: space.md },
  highlighted: {
    marginHorizontal: -(space.sm + 4),
    paddingHorizontal: space.sm + 4,
    borderRadius: radius.card,
    borderCurve: "continuous",
  },
  /** Under the row's text: the 48 pt leading plus the 14 gap. */
  note: {
    gap: space.sm,
    marginLeft: ACTIVITY_LEAD + ROW_GAP,
    marginBottom: space.sm,
    padding: space.md - 4,
    borderRadius: radius.option,
    borderCurve: "continuous",
  },
});

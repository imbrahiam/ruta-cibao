import { ChevronRight, type LucideIcon } from "lucide-react-native";
import { Children, Fragment, isValidElement, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Icon } from "./icon";
import { type BadgeTone, StatusTag } from "./tags";
import { Text } from "./text";
import { radius, space, useTheme } from "./theme";

export type RowProps = {
  title: string;
  subtitle?: string;
  /** The current value, quiet, before the chevron. */
  value?: string;
  /** A value that reads as a chip (a status, a count's word), instead of plain text. */
  chip?: { label: string; tone?: BadgeTone; icon?: LucideIcon };
  /** A count in a pine pill (unread, pending). Hidden at zero. */
  badge?: number;
  icon?: LucideIcon;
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
 * One line of a group: a thin glyph, a title, an optional value or chip and
 * where it leads. A pressed row tints to `paper3`.
 */
export function Row({
  title,
  subtitle,
  value,
  chip,
  badge,
  icon,
  onPress,
  destructive,
  chevron,
  accessory,
  accessibilityHint,
  selected,
  testID,
}: RowProps) {
  const { colors } = useTheme();
  const showChevron = chevron ?? (!!onPress && !destructive);

  const body = (
    <View style={styles.row}>
      {icon ? (
        <View style={styles.iconSlot}>
          <Icon
            as={icon}
            size={20}
            strokeWidth={1.75}
            color={destructive ? colors.danger : colors.text}
          />
        </View>
      ) : null}
      <View style={styles.rowText}>
        <Text tone={destructive ? "danger" : "primary"}>{title}</Text>
        {subtitle ? (
          <Text variant="callout" tone="tertiary">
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
        <StatusTag label={chip.label} tone={chip.tone} icon={chip.icon} />
      ) : value ? (
        <Text
          variant="callout"
          tone="tertiary"
          numberOfLines={1}
          style={styles.value}
        >
          {value}
        </Text>
      ) : null}
      {accessory ??
        (showChevron ? (
          <Icon as={ChevronRight} size={16} color="textDisabled" />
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
      accessibilityLabel={[title, chip?.label ?? value]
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

/** Rows that belong together, on one quiet slab with a hairline between them. */
export function RowGroup({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const rows = Children.toArray(children).filter(isValidElement<RowProps>);
  return (
    <View style={[styles.group, { backgroundColor: colors.paper2 }]}>
      {rows.map((row, index) => (
        <Fragment key={row.key ?? index}>
          {index > 0 ? (
            <View
              style={[
                styles.separator,
                {
                  backgroundColor: colors.line,
                  marginStart: row.props.icon ? 14 + 24 + 14 : 14,
                },
              ]}
            />
          ) : null}
          {row}
        </Fragment>
      ))}
    </View>
  );
}

export type ListSectionProps = {
  title?: string;
  footer?: string;
  children: ReactNode;
};

/** A titled `RowGroup` with an optional footnote, the way Settings lays out rows. */
export function ListSection({ title, footer, children }: ListSectionProps) {
  return (
    <View style={styles.section}>
      {title ? (
        <Text
          variant="label"
          tone="secondary"
          style={styles.sectionTitle}
          accessibilityRole="header"
        >
          {title}
        </Text>
      ) : null}
      <RowGroup>{children}</RowGroup>
      {footer ? (
        <Text variant="callout" tone="tertiary" style={styles.footer}>
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

/** The older names for `Row`. */
export const ListRow = Row;
export type ListRowProps = RowProps;

const styles = StyleSheet.create({
  section: { gap: space.sm },
  sectionTitle: { paddingHorizontal: 14 },
  group: {
    borderRadius: radius.card,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  separator: { height: StyleSheet.hairlineWidth },
  footer: { paddingHorizontal: 14 },
  row: {
    minHeight: 56,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  /** Leading glyphs are thin, in ink, aligned on one column. */
  iconSlot: { width: 24, alignItems: "center", justifyContent: "center" },
  rowText: { flex: 1, gap: 2 },
  value: { maxWidth: "45%" },
  badge: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: 8,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
});

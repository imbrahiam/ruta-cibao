import type { LucideIcon } from "lucide-react-native";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Icon } from "./icon";
import { type Haptic, PressableScale } from "./pressable";
import { Text } from "./text";
import { radius, space, type, useTheme } from "./theme";

/**
 * The native `PillStyle`: `ink` is the one main action (pine, or the colour of
 * the thing it acts on), `tonal` a softer pine, `quiet` a plain slab,
 * `outline` a hairline, `danger` a slab with danger ink.
 */
export type PillKind = "ink" | "tonal" | "outline" | "quiet" | "danger";

export type PillButtonProps = {
  label: string;
  onPress?: () => void;
  kind?: PillKind;
  /** 40 pt high instead of 52, for secondary actions and tight rows. */
  compact?: boolean;
  /** Stretches to the container width (default); off leaves it to the parent's alignment. */
  fill?: boolean;
  /** The main action in the colour of what it acts on (a place's tone), not the brand's. */
  tint?: string;
  icon?: LucideIcon;
  /** Shows a spinner, keeps the width, and blocks a second press. */
  loading?: boolean;
  disabled?: boolean;
  haptic?: Haptic;
  accessibilityHint?: string;
  testID?: string;
};

/**
 * One pill per view is the main action; the rest are tonal, quiet or outline.
 * Labels are verbs from the catalogue. A disabled main action rests as a quiet
 * slab, not a faded green one.
 */
export function PillButton({
  label,
  onPress,
  kind = "ink",
  compact = false,
  fill = true,
  tint,
  icon,
  loading = false,
  disabled = false,
  haptic = "light",
  accessibilityHint,
  testID,
}: PillButtonProps) {
  const { colors } = useTheme();
  const inactive = disabled || loading;
  const off = kind === "ink" && disabled;

  const background = off
    ? colors.paper3
    : kind === "ink"
      ? (tint ?? colors.accent)
      : kind === "tonal"
        ? colors.brandSoft
        : kind === "outline"
          ? "transparent"
          : colors.paper2;
  const foreground = off
    ? colors.textTertiary
    : kind === "ink"
      ? colors.onAccent
      : kind === "tonal"
        ? colors.brandDeep
        : kind === "danger"
          ? colors.danger
          : colors.text;

  return (
    <PressableScale
      testID={testID}
      onPress={inactive ? undefined : onPress}
      disabled={inactive}
      haptic={haptic}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      hitSlop={compact ? 2 : 0}
      containerStyle={fill ? styles.fill : null}
      style={[
        styles.pill,
        {
          minHeight: compact ? 40 : 52,
          paddingHorizontal: compact ? space.md : 22,
          backgroundColor: background,
          opacity: disabled && !off ? 0.4 : 1,
        },
        kind === "outline" && {
          borderWidth: 1,
          borderColor: colors.textDisabled,
        },
      ]}
    >
      <View style={[styles.content, loading && styles.hidden]}>
        {icon ? (
          <Icon as={icon} size={compact ? 16 : 19} color={foreground} />
        ) : null}
        <Text
          style={[
            compact ? type.label : type.bodyStrong,
            { color: foreground, fontWeight: kind === "ink" ? "600" : "500" },
          ]}
          numberOfLines={1}
        >
          {label}
        </Text>
      </View>
      {loading ? (
        <ActivityIndicator style={StyleSheet.absoluteFill} color={foreground} />
      ) : null}
    </PressableScale>
  );
}

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "tertiary"
  | "destructive"
  | "inverse";

export type ButtonSize = "lg" | "md" | "sm";

export type ButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  loading?: boolean;
  disabled?: boolean;
  /** Stretches to the container width. */
  block?: boolean;
  haptic?: Haptic;
  accessibilityHint?: string;
  testID?: string;
};

const KIND: Record<ButtonVariant, PillKind> = {
  primary: "ink",
  secondary: "quiet",
  tertiary: "tonal",
  destructive: "danger",
  inverse: "ink",
};

/**
 * The older button API, now a thin layer over `PillButton` so every button in
 * the app is one component: `primary` is `ink`, `secondary` `quiet`, `tertiary`
 * `tonal`, `destructive` `danger`; `lg` is the full pill, `md` and `sm` compact.
 * New code uses `PillButton`.
 */
export function Button({
  variant = "primary",
  size = "lg",
  block = false,
  ...rest
}: ButtonProps) {
  return (
    <PillButton
      {...rest}
      kind={KIND[variant]}
      compact={size !== "lg"}
      fill={block}
    />
  );
}

const styles = StyleSheet.create({
  fill: { alignSelf: "stretch" },
  pill: {
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    borderCurve: "continuous",
  },
  content: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  hidden: { opacity: 0 },
});

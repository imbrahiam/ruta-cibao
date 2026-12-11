import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { KeyboardStickyView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "./icon";
import { type Haptic, PressableScale } from "./pressable";
import { Text } from "./text";
import { radius, space, type, useTheme, withAlpha } from "./theme";

/**
 * The native `PillStyle`: `ink` is the one main action (pine in light, a light
 * pill with a dark label in dark mode, or the colour of the thing it acts on),
 * `tonal` a softer pine, `quiet` a grey slab, `outline` a ring, `danger` a
 * slab with danger ink.
 */
type PillKind = "ink" | "tonal" | "outline" | "quiet" | "danger";

type PillButtonProps = {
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
  /** The chosen option: a pine outline, never black. */
  selected?: boolean;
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
  selected = false,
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
      ? (tint ?? colors.primary)
      : kind === "tonal"
        ? colors.brandSoft
        : kind === "outline"
          ? "transparent"
          : colors.paper3;
  const foreground = off
    ? colors.textTertiary
    : kind === "ink"
      ? tint
        ? colors.onAccent
        : colors.onPrimary
      : kind === "tonal"
        ? colors.brandDeep
        : kind === "outline"
          ? colors.accentInk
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
      accessibilityState={{ disabled: inactive, busy: loading, selected }}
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
        kind === "outline" && { borderWidth: 1.5, borderColor: colors.line },
        selected && { borderWidth: 2, borderColor: colors.accentInk },
      ]}
    >
      <View style={[styles.content, loading && styles.hidden]}>
        {icon ? (
          <Icon as={icon} size={compact ? 16 : 19} color={foreground} />
        ) : null}
        <Text
          style={[
            compact ? type.callout : type.heading,
            { color: foreground, fontWeight: "600" },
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

type ButtonSize = "lg" | "md" | "sm";

type ButtonProps = Omit<
  PillButtonProps,
  "kind" | "compact" | "fill" | "tint"
> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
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

/** Room a screen's scroll content leaves for a one-button `ActionBar`, plus the bottom inset. */
export const ACTION_BAR_SPACE = 108;

/**
 * The screen's bottom actions: full-width pills pinned to the bottom edge,
 * stacked with the main one last (`children`) under an optional quiet one
 * (`secondary`). It rides 16 pt above the keyboard, so a step's button never
 * hides behind it. Place it as the last child of the screen's root view; it
 * floats over the content, with a short fade so lists scroll under it.
 */
export function ActionBar({
  children,
  secondary,
  onSheet = false,
}: {
  children: ReactNode;
  secondary?: ReactNode;
  /** The bar sits on a sheet's white surface, not on the page. */
  onSheet?: boolean;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, space.md);
  const ground = onSheet ? colors.background : colors.page;
  return (
    <KeyboardStickyView
      offset={{ closed: 0, opened: bottom - space.md }}
      style={styles.bar}
    >
      <View
        pointerEvents="none"
        style={[
          styles.fade,
          {
            experimental_backgroundImage: `linear-gradient(180deg, ${withAlpha(ground, 0)}, ${ground})`,
          },
        ]}
      />
      <View
        style={[
          styles.actions,
          { backgroundColor: ground, paddingBottom: bottom },
        ]}
      >
        {secondary}
        {children}
      </View>
    </KeyboardStickyView>
  );
}

const styles = StyleSheet.create({
  bar: { position: "absolute", left: 0, right: 0, bottom: 0 },
  fade: { height: space.lg },
  actions: {
    gap: space.sm,
    paddingHorizontal: space.md,
  },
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

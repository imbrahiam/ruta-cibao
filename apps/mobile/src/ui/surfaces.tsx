import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import { useReduceTransparency } from "./a11y";
import { Icon } from "./icon";
import { type Haptic, PressableScale } from "./pressable";
import {
  floating,
  motion,
  type Palette,
  radius,
  raised,
  space,
  useTheme,
  withAlpha,
} from "./theme";

export type CardProps = {
  children: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
};

/** Content on paper: a card surface with a hairline, no lift. */
export function Card({
  children,
  onPress,
  style,
  padded = true,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: CardProps) {
  const { colors, scheme } = useTheme();
  const surface = [
    styles.card,
    raised(scheme),
    {
      backgroundColor: colors.surface,
      borderColor: colors.hairline,
      padding: padded ? space.md : 0,
    },
    style,
  ];
  if (!onPress) {
    return (
      <View style={surface} testID={testID}>
        {children}
      </View>
    );
  }
  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      scaleTo={motion.cardPressScale}
      haptic="none"
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      style={surface}
    >
      {children}
    </PressableScale>
  );
}

/** The smallest touch target of an icon button; a smaller disc keeps this reach. */
const TARGET = 44;

export type IconButtonVariant =
  /** A quiet slab in the content. */
  | "plain"
  /** A white disc with a shadow, for controls over the map. */
  | "floating"
  /** The ways out (close, back): Liquid Glass on iOS 26, a floating disc elsewhere. */
  | "glass"
  | "filled"
  | "tinted"
  /** A plain white line glyph on the brand header, no disc. */
  | "onBrand";

export type IconButtonProps = {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  variant?: IconButtonVariant;
  /** Diameter of the visible disc; the touch target stays at least 44. */
  size?: number;
  iconColor?: keyof Palette;
  haptic?: Haptic;
  selected?: boolean;
  disabled?: boolean;
  testID?: string;
};

let glassAvailable: boolean | null = null;
function hasLiquidGlass(): boolean {
  glassAvailable ??= isLiquidGlassAvailable();
  return glassAvailable;
}

/**
 * A round, labelled control. The label is what VoiceOver says. One component
 * for every icon button in the app: only the variant changes.
 */
export function IconButton({
  icon,
  label,
  onPress,
  variant = "plain",
  size = TARGET,
  iconColor,
  haptic = "light",
  selected,
  disabled,
  testID,
}: IconButtonProps) {
  const { colors, scheme } = useTheme();
  const reduceTransparency = useReduceTransparency();
  const onBrand = variant === "onBrand";
  const glyphSize = onBrand ? 22 : Math.round(size * 0.42);
  const color =
    iconColor ??
    (variant === "filled"
      ? "onAccent"
      : variant === "tinted"
        ? "accent"
        : onBrand
          ? "onStatus"
          : "text");
  const disc = {
    width: size,
    height: size,
    borderRadius: size / 2,
  } as const;
  const glass = variant === "glass" && hasLiquidGlass() && !reduceTransparency;
  const lifted = variant === "floating" || (variant === "glass" && !glass);

  const content = (
    <Icon as={icon} size={glyphSize} color={color} strokeWidth={2} />
  );

  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      haptic={haptic}
      hitSlop={size < TARGET ? Math.ceil((TARGET - size) / 2) : 0}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      style={[
        styles.round,
        disc,
        lifted && [
          floating(scheme),
          {
            backgroundColor: colors.card,
            borderColor: withAlpha(colors.text, 0.07),
            borderWidth: StyleSheet.hairlineWidth * 2,
          },
        ],
        variant === "plain" && { backgroundColor: colors.paper2 },
        variant === "filled" && { backgroundColor: colors.accent },
        variant === "tinted" && { backgroundColor: colors.brandSoft },
        disabled && { opacity: 0.45 },
      ]}
    >
      {glass ? (
        <GlassView
          isInteractive
          colorScheme={scheme}
          glassEffectStyle="regular"
          style={[styles.round, disc]}
        >
          {content}
        </GlassView>
      ) : (
        content
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.card,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
  },
  round: {
    alignItems: "center",
    justifyContent: "center",
  },
});

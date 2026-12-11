import { SymbolView } from "expo-symbols";
import { useEffect } from "react";
import { Platform, StyleSheet } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { Icon } from "./icon";
import { haptic as playHaptic } from "./pressable";
import { spring, timing, useTheme } from "./theme";

/**
 * The one success moment: a disc in the main pill's fill (pine in light, the
 * light pill in dark) with its label colour as the check. It pops from 0.6 to
 * full size with `spring.pop`, the check bounces once (iOS), and the success
 * haptic lands on the first frame. Reduced motion: a 150 ms fade, no scale.
 * Decorative: the title beside it says what succeeded.
 */
export function SuccessMark({
  size = 88,
  haptic = true,
}: {
  size?: number;
  /** Off when the screen already played the success haptic. */
  haptic?: boolean;
}) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const shown = useSharedValue(0);

  useEffect(() => {
    if (haptic) void playHaptic("success");
    shown.set(
      reduced
        ? withTiming(1, { duration: timing.fast })
        : withSpring(1, spring.pop),
    );
  }, [haptic, reduced, shown]);

  const appear = useAnimatedStyle(() => {
    const progress = shown.get();
    return {
      opacity: Math.min(progress, 1),
      transform: [{ scale: reduced ? 1 : 0.6 + 0.4 * progress }],
    };
  });

  const glyph = Math.round(size * 0.46);
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.disc,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.primary,
        },
        appear,
      ]}
    >
      {Platform.OS === "ios" ? (
        <SymbolView
          name="checkmark"
          size={glyph}
          weight="bold"
          tintColor={colors.onPrimary}
          type="monochrome"
          animationSpec={
            reduced
              ? undefined
              : { effect: { type: "bounce", wholeSymbol: true } }
          }
        />
      ) : (
        <Icon
          name="check"
          size={glyph}
          color={colors.onPrimary}
          weight="semibold"
        />
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  disc: {
    alignItems: "center",
    justifyContent: "center",
  },
});

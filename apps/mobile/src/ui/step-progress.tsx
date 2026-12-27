import { StyleSheet, View } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { curve, radius, space, timing, useTheme } from "./theme";

/**
 * Where a person is in a flow of steps: one 4 pt segment per step, filled in
 * `accentInk` (it lifts to mint in dark) up to the current one. Each fill
 * grows on `timing.slow` and jumps under reduced motion. With a `label`
 * ("Paso 2 de 3") it is a progress bar for screen readers; without one the
 * words on screen already say it and the bar is hidden from them.
 */
export function StepProgress({
  step,
  total,
  label,
}: {
  /** The current step, from 1. */
  step: number;
  total: number;
  label?: string;
}) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const segments = Array.from({ length: total }, (_, index) => index + 1);
  return (
    <View
      style={styles.segments}
      accessibilityRole={label ? "progressbar" : undefined}
      accessibilityLabel={label}
      accessibilityValue={label ? { min: 0, max: total, now: step } : undefined}
      accessibilityElementsHidden={!label}
      importantForAccessibility={label ? "yes" : "no-hide-descendants"}
    >
      {segments.map((segment) => (
        <View
          key={segment}
          style={[styles.track, { backgroundColor: colors.paper3 }]}
        >
          <Animated.View
            style={{
              height: "100%",
              width: segment <= step ? "100%" : "0%",
              backgroundColor: colors.accentInk,
              transitionProperty: "width",
              transitionDuration: reduced ? 0 : timing.slow,
              transitionTimingFunction: curve.out,
            }}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  segments: { flex: 1, flexDirection: "row", gap: space.sm },
  track: {
    flex: 1,
    height: 4,
    borderRadius: radius.pill,
    overflow: "hidden",
  },
});

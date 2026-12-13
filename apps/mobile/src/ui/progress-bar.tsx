import { useEffect } from "react";
import { type DimensionValue, StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
} from "react-native-reanimated";
import { radius, spring, useTheme } from "./theme";

/**
 * How far along something is (a rank, a badge, a download): an 8 pt pill
 * track in `paper3` with the pine fill. The fill settles to a new value on
 * `spring.settle`; under reduced motion it jumps. Hidden from screen readers:
 * the words or figure beside it say the same.
 */
export function ProgressBar({
  value,
  width = "100%",
  delay = 0,
  testID,
}: {
  /** 0 to 1. */
  value: number;
  width?: DimensionValue;
  /** Wait before the first fill, so it plays once the screen has settled. */
  delay?: number;
  testID?: string;
}) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const target = Math.max(0, Math.min(1, value));
  const shown = useSharedValue(reduced ? target : 0);
  useEffect(() => {
    shown.value = reduced
      ? target
      : withDelay(delay, withSpring(target, spring.settle));
  }, [shown, reduced, target, delay]);
  const fill = useAnimatedStyle(() => ({ width: `${shown.value * 100}%` }));
  return (
    <View
      testID={testID}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.track, { width, backgroundColor: colors.paper3 }]}
    >
      <Animated.View
        style={[styles.fill, { backgroundColor: colors.accent }, fill]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 8, borderRadius: radius.pill, overflow: "hidden" },
  fill: { height: "100%", borderRadius: radius.pill },
});

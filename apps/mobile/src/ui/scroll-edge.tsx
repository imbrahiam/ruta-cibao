import { useCallback, useState } from "react";
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  StyleSheet,
  type ViewStyle,
} from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { curve, timing, useTheme, withAlpha } from "./theme";

/**
 * Whether the content has scrolled under the edge. Pass `onScroll` with
 * `scrollEventThrottle={16}`; `scrolled` flips once past `threshold`.
 */
export function useScrollEdge(threshold = 4) {
  const [scrolled, setScrolled] = useState(false);
  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const next = event.nativeEvent.contentOffset.y > threshold;
      setScrolled((current) => (current === next ? current : next));
    },
    [threshold],
  );
  return { scrolled, onScroll };
}

/**
 * A soft three-stop fade (solid, 90 % at 40 %, clear), hung on the edge of a custom
 * header (or a bottom bar) so content scrolls under it instead of being cut.
 * Absolute and touch-transparent: place it as the last child of the header;
 * it hangs just outside that edge.
 */
export function ScrollEdge({
  visible,
  edge = "top",
  color,
  height = 24,
  style,
}: {
  visible: boolean;
  edge?: "top" | "bottom";
  /** A `#RRGGBB` string; the page surface by default. */
  color?: string;
  height?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const solid = color ?? colors.page;
  const clear = withAlpha(solid, 0);
  const soft = withAlpha(solid, 0.9);
  const direction = edge === "top" ? "180deg" : "0deg";
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.edge,
        // Hung by its own height from the parent's edge. A percentage here is
        // read against the parent's content box, so under a padded header the
        // fade landed inside it, over its buttons.
        edge === "top" ? { bottom: -height } : { top: -height },
        {
          height,
          opacity: visible ? 1 : 0,
          experimental_backgroundImage: `linear-gradient(${direction}, ${solid} 0%, ${soft} 40%, ${clear} 100%)`,
          transitionProperty: "opacity",
          transitionDuration: reduced ? 0 : timing.fast,
          transitionTimingFunction: curve.out,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  edge: { position: "absolute", left: 0, right: 0 },
});

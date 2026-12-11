import type { ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { curve, motion } from "./theme";

/**
 * Content rises into place once, staggered by its order on the page (40 ms
 * per step, 8 pt of travel, 320 ms). Only the first six siblings stagger, so a
 * long page never waits on its tail. Reduced motion: it is simply there.
 */
export function Rise({
  order = 0,
  children,
  style,
}: {
  order?: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  if (reduced) return <Animated.View style={style}>{children}</Animated.View>;
  return (
    <Animated.View
      style={[
        style,
        {
          animationName: {
            from: {
              opacity: 0,
              transform: [{ translateY: motion.riseOffset }],
            },
            to: { opacity: 1, transform: [{ translateY: 0 }] },
          },
          animationDuration: `${motion.rise.duration}ms`,
          animationDelay: `${Math.min(order, motion.riseMaxStagger) * motion.riseStagger}ms`,
          animationFillMode: "backwards",
          animationTimingFunction: curve.out,
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

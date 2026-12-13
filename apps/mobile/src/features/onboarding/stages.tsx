import { StyleSheet, View } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { Icon } from "@/ui/icon";
import { curve, radius, useTheme, withAlpha } from "@/ui/theme";

/**
 * The art's height at its first sketch's size: the pin and its stand. The
 * outer ring reaches `RING_BELOW` further down, which the stage keeps as a
 * bottom margin.
 */
const UNIT_HEIGHT = 104;
const RING_BELOW = 12;
/** The smallest and largest the art is drawn, as multiples of that sketch. */
export const BEACON_SCALE = { min: 1.2, max: 2.4 } as const;

/** The scale at which the art takes most of `height`, within `BEACON_SCALE`. */
export function beaconScale(height: number): number {
  const fit = (height * 0.85) / (UNIT_HEIGHT + RING_BELOW);
  return Math.min(BEACON_SCALE.max, Math.max(BEACON_SCALE.min, fit));
}

/**
 * The location step: a pin with rings going out from where it stands, in
 * `accentInk` so it stays visible in dark mode. Decorative: hidden from
 * screen readers, the headline says what the step is.
 */
export function BeaconStage({
  scale = 1.4,
  playing = true,
}: {
  /** The art's size; `beaconScale` fits it to the room it has. */
  scale?: number;
  /** Off while its page is out of view: the rings rest instead of pulsing unseen. */
  playing?: boolean;
}) {
  const { colors, scheme } = useTheme();
  const still = useReducedMotion() || !playing;
  return (
    <View
      style={[
        styles.stage,
        { height: UNIT_HEIGHT * scale, marginBottom: RING_BELOW * scale },
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {[0, 1, 2].map((ring) => (
        <Animated.View
          key={ring}
          style={[
            styles.ring,
            {
              width: (64 + ring * 46) * scale,
              height: (20 + ring * 15) * scale,
              borderColor: withAlpha(
                colors.accentInk,
                scheme === "dark" ? 0.8 : 0.3,
              ),
              bottom: (2 - ring * 7) * scale,
              opacity: still ? 0.5 : undefined,
            },
            still
              ? null
              : {
                  animationName: {
                    from: { opacity: 0.9, transform: [{ scale: 0.9 }] },
                    to: { opacity: 0.18, transform: [{ scale: 1.08 }] },
                  },
                  animationDuration: "1800ms",
                  animationDelay: `${ring * 220}ms`,
                  animationDirection: "alternate",
                  animationIterationCount: "infinite",
                  animationTimingFunction: curve.inOut,
                },
          ]}
        />
      ))}
      <View style={{ marginBottom: 18 * scale }}>
        <Icon
          name="pin"
          size={82 * scale}
          color={colors.accentInk}
          weight="regular"
          filled
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    alignSelf: "stretch",
    alignItems: "center",
    justifyContent: "flex-end",
  },
  ring: { position: "absolute", borderRadius: radius.pill, borderWidth: 1.5 },
});

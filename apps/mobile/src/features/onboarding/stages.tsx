import { StyleSheet, View } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { Icon } from "@/ui/icon";
import { curve, useTheme, withAlpha } from "@/ui/theme";

/** The art is drawn at 1.6 times its first sketch, centred in a 240 pt stage. */
const SCALE = 1.6;
const STAGE_HEIGHT = 240;

/**
 * The location step: a pin with rings going out from where it stands, in
 * `accentInk` so it stays visible in dark mode. Decorative: hidden from
 * screen readers, the headline says what the step is.
 */
export function BeaconStage() {
  const { colors, scheme } = useTheme();
  const reduced = useReducedMotion();
  return (
    <View
      style={styles.stage}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {[0, 1, 2].map((ring) => (
        <Animated.View
          key={ring}
          style={[
            styles.ring,
            {
              width: (64 + ring * 46) * SCALE,
              height: (20 + ring * 15) * SCALE,
              borderColor: withAlpha(
                colors.accentInk,
                scheme === "dark" ? 0.6 : 0.3,
              ),
              bottom: (2 - ring * 7) * SCALE,
              opacity: reduced ? 0.5 : undefined,
            },
            reduced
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
      <View style={{ marginBottom: 18 * SCALE }}>
        <Icon
          name="pin"
          size={82 * SCALE}
          color={colors.accentInk}
          weight="regular"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    alignSelf: "stretch",
    height: STAGE_HEIGHT,
    alignItems: "center",
    justifyContent: "flex-end",
  },
  ring: { position: "absolute", borderRadius: 999, borderWidth: 1.5 },
});

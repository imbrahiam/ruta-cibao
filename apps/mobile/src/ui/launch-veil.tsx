import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { StyleSheet } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { curve, palettes } from "./theme";

/**
 * The launch screen's last beat: flat pine with the white mark, held 350 ms,
 * then it fades over 400 ms while the mark swells to 1.35 (no swell with
 * reduced motion), and is gone at 800 ms. Pine in both appearances, the same
 * as the native splash, so there is no flash.
 */
export function LaunchVeil() {
  const reduced = useReducedMotion();
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setGone(true), 800);
    return () => clearTimeout(timer);
  }, []);

  if (gone) return null;
  const timing = {
    animationDuration: "400ms",
    animationDelay: "350ms",
    animationFillMode: "forwards",
    animationTimingFunction: curve.out,
  } as const;
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        StyleSheet.absoluteFill,
        styles.veil,
        {
          animationName: { from: { opacity: 1 }, to: { opacity: 0 } },
          ...timing,
        },
      ]}
    >
      <Animated.View
        style={
          reduced
            ? null
            : {
                animationName: {
                  from: { transform: [{ scale: 1 }] },
                  to: { transform: [{ scale: 1.35 }] },
                },
                ...timing,
              }
        }
      >
        <Image
          source={require("../../assets/images/splash-icon.png")}
          style={styles.mark}
          contentFit="contain"
        />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  veil: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palettes.light.pine,
  },
  mark: { width: 96, height: 96 },
});

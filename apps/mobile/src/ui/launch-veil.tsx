import { Image } from "expo-image";
import { useEffect, useState, useSyncExternalStore } from "react";
import { StyleSheet } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { curve, palettes } from "./theme";

type VeilSource = "map" | "welcome";

/** The veil never lifts sooner, so the mark is seen and not flashed. */
const FLOOR = 350;
/** Nor later: a slow map or network never holds the app behind it. */
const CEILING = 1500;
/** The mark leaves first, so it never crosses the screen underneath. */
const MARK_FADE = 120;
/** Then the pine. */
const COLOR_FADE = 220;
const REDUCED_FADE = 150;

let awaited: VeilSource = "map";
const released = new Set<VeilSource>();
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const isReleased = () => released.has(awaited);

/**
 * What the veil waits for before it lifts: the map (the default) or the
 * welcome. Startup sets it once it knows which screen comes first.
 */
export function setLaunchVeilAwaits(source: VeilSource) {
  awaited = source;
  notify();
}

/** The awaited screen is drawn and ready to be seen (map tiles and markers, or the welcome). */
export function releaseLaunchVeil(source: VeilSource) {
  if (released.has(source)) return;
  released.add(source);
  notify();
}

/**
 * The launch screen's last beat: flat pine with the white 96 pt mark, the
 * same as the native splash in both appearances, so there is no flash. It
 * holds until the first screen says it is ready (never before 350 ms, always
 * by 1500 ms). Then the mark fades out over 120 ms and the pine after it over
 * 220 ms, so the mark never lies across the first screen's headline. Reduced
 * motion: one 150 ms fade.
 */
export function LaunchVeil() {
  const reduced = useReducedMotion();
  const ready = useSyncExternalStore(subscribe, isReleased);
  const [phase, setPhase] = useState<"hold" | "fade" | "gone">("hold");
  const [shownAt] = useState(() => Date.now());

  useEffect(() => {
    const ceiling = setTimeout(() => setPhase("fade"), CEILING);
    return () => clearTimeout(ceiling);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const wait = Math.max(0, FLOOR - (Date.now() - shownAt));
    const timer = setTimeout(() => setPhase("fade"), wait);
    return () => clearTimeout(timer);
  }, [ready, shownAt]);

  useEffect(() => {
    if (phase !== "fade") return;
    const timer = setTimeout(
      () => setPhase("gone"),
      reduced ? REDUCED_FADE : MARK_FADE + COLOR_FADE,
    );
    return () => clearTimeout(timer);
  }, [phase, reduced]);

  if (phase === "gone") return null;
  const fading = phase === "fade";
  const fadeOut = (duration: number, delay = 0) =>
    ({
      animationName: { from: { opacity: 1 }, to: { opacity: 0 } },
      animationDuration: `${duration}ms`,
      animationDelay: `${delay}ms`,
      animationFillMode: "forwards",
      animationTimingFunction: curve.out,
    }) as const;
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        StyleSheet.absoluteFill,
        styles.veil,
        fading
          ? reduced
            ? fadeOut(REDUCED_FADE)
            : fadeOut(COLOR_FADE, MARK_FADE)
          : null,
      ]}
    >
      <Animated.View style={fading && !reduced ? fadeOut(MARK_FADE) : null}>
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

import { type ComponentProps, useEffect, useState } from "react";
import { Marker } from "react-native-maps";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { ease, timing } from "@/ui/theme";

/** Time for the native snapshot to pick up the last frame once settled. */
export const SETTLE_MS = 300;
/** A picture that neither loads nor fails stops holding the snapshot open. */
const GIVE_UP_MS = 4000;
/** How far a marker steps back while something else is in hand. */
const DIM = 0.6;

/**
 * A marker drawn by a React view. The native map snapshots it, so
 * `tracksViewChanges` stays on only until the view is `ready` (its photo
 * loaded or failed, its entrance finished) and `settle` ms after, then off,
 * so the map never redraws it while panning and it never flickers. Any change
 * of `changes` or `dimmed` turns tracking back on for `settle` ms, so the
 * marker animates in place instead of being remounted.
 */
export function ViewMarker({
  ready = true,
  settle = SETTLE_MS,
  dimmed = false,
  changes,
  children,
  ...props
}: Omit<ComponentProps<typeof Marker>, "tracksViewChanges" | "opacity"> & {
  ready?: boolean;
  /** How long to keep tracking once ready or changed, for an animation. */
  settle?: number;
  /** Something else is selected: fade to 0.6 in 150 ms. */
  dimmed?: boolean;
  /** A value whose change animates the marker's view (its selection). */
  changes?: string | number | boolean;
}) {
  const reduced = useReducedMotion();
  const [tracking, setTracking] = useState(true);
  const opacity = useSharedValue(dimmed ? DIM : 1);

  useEffect(() => {
    const next = dimmed ? DIM : 1;
    opacity.set(
      reduced
        ? next
        : withTiming(next, { duration: timing.fast, easing: ease.out }),
    );
  }, [dimmed, reduced, opacity]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `changes` and `dimmed` only restart tracking
  useEffect(() => {
    // A picture arriving after the give-up still gets its snapshot.
    setTracking(true);
    const timer = setTimeout(
      () => setTracking(false),
      ready ? settle : GIVE_UP_MS,
    );
    return () => clearTimeout(timer);
  }, [ready, settle, changes, dimmed]);

  const faded = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return (
    <Marker {...props} tracksViewChanges={tracking}>
      <Animated.View pointerEvents="none" collapsable={false} style={faded}>
        {children}
      </Animated.View>
    </Marker>
  );
}

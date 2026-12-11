import { type ComponentProps, useEffect, useState } from "react";
import { Platform } from "react-native";
import { Marker } from "react-native-maps";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { ease, timing } from "@/ui/theme";
import { usesGoogleMaps } from "./basemap";
import {
  type MapSize,
  markerAnchor,
  markerCenterOffset,
  type ScreenPoint,
} from "./geometry";

/** Time for the native snapshot to pick up the last frame once settled. */
export const SETTLE_MS = 300;
/** A picture that neither loads nor fails stops holding the snapshot open. */
const GIVE_UP_MS = 4000;
/** How far a marker steps back while something else is in hand. */
const DIM = 0.6;
/**
 * Android redraws a tracked marker's bitmap on every frame of a child
 * animation: it dims with the marker's own opacity, at once.
 */
const NATIVE_DIM = Platform.OS === "android";

/**
 * A marker drawn by a React view of a fixed `size`, touching the map at
 * `ground` (points from its top left; the centre by default). The one place
 * that says where a marker stands: Google reads an anchor, MapKit a centre
 * offset, and each ignores the other's.
 *
 * The native map snapshots the view, so `tracksViewChanges` stays on only
 * until it is `ready` (its photo loaded or failed, its entrance finished)
 * and `settle` ms after, then off, so the map never redraws it while panning
 * and it never flickers. Any change of `changes` or `dimmed` turns tracking
 * back on for `settle` ms, so the marker animates in place instead of being
 * remounted.
 */
export function ViewMarker({
  size,
  ground,
  ready = true,
  settle = SETTLE_MS,
  dimmed = false,
  changes,
  children,
  ...props
}: Omit<
  ComponentProps<typeof Marker>,
  "anchor" | "centerOffset" | "tracksViewChanges" | "opacity"
> & {
  /** The view's fixed frame. */
  size: MapSize;
  /** Where it touches the map, from its top left; default the centre. */
  ground?: ScreenPoint;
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
  const opacity = useSharedValue(dimmed && !NATIVE_DIM ? DIM : 1);
  const point = ground ?? { x: size.width / 2, y: size.height / 2 };
  const placement = usesGoogleMaps()
    ? { anchor: markerAnchor(size, point) }
    : { centerOffset: markerCenterOffset(size, point) };

  useEffect(() => {
    if (NATIVE_DIM) return;
    const next = dimmed ? DIM : 1;
    opacity.set(
      reduced
        ? next
        : withTiming(next, { duration: timing.fast, easing: ease.out }),
    );
  }, [dimmed, reduced, opacity]);

  const viewDimmed = NATIVE_DIM ? false : dimmed;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `changes` and `viewDimmed` only restart tracking
  useEffect(() => {
    // A picture arriving after the give-up still gets its snapshot.
    setTracking(true);
    const timer = setTimeout(
      () => setTracking(false),
      ready ? settle : GIVE_UP_MS,
    );
    return () => clearTimeout(timer);
  }, [ready, settle, changes, viewDimmed]);

  const faded = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return (
    <Marker
      {...props}
      {...placement}
      opacity={NATIVE_DIM && dimmed ? DIM : 1}
      tracksViewChanges={tracking}
    >
      <Animated.View
        pointerEvents="none"
        collapsable={false}
        style={[{ width: size.width, height: size.height }, faded]}
      >
        {children}
      </Animated.View>
    </Marker>
  );
}

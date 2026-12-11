import { type ComponentProps, useEffect, useState } from "react";
import { Marker } from "react-native-maps";

/** Time for the native snapshot to pick up the last frame once settled. */
const SETTLE_MS = 300;
/** A picture that neither loads nor fails stops holding the snapshot open. */
const GIVE_UP_MS = 4000;

/**
 * A marker drawn by a React view. The native map snapshots it, so
 * `tracksViewChanges` stays on only until the view is `ready` (its photo
 * loaded or failed, its entrance finished) and a moment after, then off, so
 * the map never redraws it while panning and it never flickers.
 */
export function ViewMarker({
  ready = true,
  settle = SETTLE_MS,
  ...props
}: Omit<ComponentProps<typeof Marker>, "tracksViewChanges"> & {
  ready?: boolean;
  /** How long to keep tracking once ready, for an entrance animation. */
  settle?: number;
}) {
  const [tracking, setTracking] = useState(true);
  useEffect(() => {
    // A picture arriving after the give-up still gets its snapshot.
    setTracking(true);
    const timer = setTimeout(
      () => setTracking(false),
      ready ? settle : GIVE_UP_MS,
    );
    return () => clearTimeout(timer);
  }, [ready, settle]);
  return <Marker {...props} tracksViewChanges={tracking} />;
}

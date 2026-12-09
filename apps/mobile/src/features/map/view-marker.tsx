import { type ComponentProps, useEffect, useState } from "react";
import { Marker } from "react-native-maps";

/** Give the native snapshot time to pick up its React view on first layout. */
export function ViewMarker(
  props: Omit<ComponentProps<typeof Marker>, "tracksViewChanges">,
) {
  const [tracking, setTracking] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setTracking(false), 300);
    return () => clearTimeout(timer);
  }, []);
  return <Marker {...props} tracksViewChanges={tracking} />;
}

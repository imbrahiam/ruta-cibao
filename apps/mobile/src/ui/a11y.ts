import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

/** The system's Reduce Transparency setting (iOS); glass and blur give way to solid fills. */
export function useReduceTransparency(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceTransparencyEnabled()
      .then((value) => {
        if (live) setReduced(value);
      })
      .catch(() => undefined); // expected: the setting is iOS-only; elsewhere transparency stays on.
    const subscription = AccessibilityInfo.addEventListener(
      "reduceTransparencyChanged",
      setReduced,
    );
    return () => {
      live = false;
      subscription.remove();
    };
  }, []);
  return reduced;
}

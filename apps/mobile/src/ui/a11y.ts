import { useEffect, useState, useSyncExternalStore } from "react";
import { AccessibilityInfo, Platform } from "react-native";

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

let increaseContrast = false;
let contrastStarted = false;
const contrastListeners = new Set<() => void>();

function setIncreaseContrast(next: boolean) {
  if (next === increaseContrast) return;
  increaseContrast = next;
  for (const listener of contrastListeners) listener();
}

/** One native listener for the whole app, started by the first subscriber. */
function startContrastListener() {
  if (contrastStarted) return;
  contrastStarted = true;
  const ios = Platform.OS === "ios";
  const read = ios
    ? AccessibilityInfo.isDarkerSystemColorsEnabled()
    : AccessibilityInfo.isHighTextContrastEnabled();
  read.then(setIncreaseContrast).catch(() => undefined); // expected: the setting may be missing on this platform.
  AccessibilityInfo.addEventListener(
    ios ? "darkerSystemColorsChanged" : "highTextContrastChanged",
    setIncreaseContrast,
  );
}

function subscribeContrast(listener: () => void) {
  startContrastListener();
  contrastListeners.add(listener);
  return () => {
    contrastListeners.delete(listener);
  };
}

/** iOS Increase Contrast (darker system colours) or Android high text contrast. */
export function useIncreaseContrast(): boolean {
  return useSyncExternalStore(subscribeContrast, () => increaseContrast);
}

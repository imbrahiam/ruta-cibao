import { router, useRootNavigationState } from "expo-router";
import { useEffect } from "react";

let decided = false;

/**
 * Opens the welcome once per launch when it is due: `step` comes from
 * `welcomeStartStep()`, read during startup while the splash is still up, so
 * the welcome is pushed on the navigator's first ready frame, under the launch
 * veil, and the map never shows before it. Renders nothing. Mount once inside
 * the root layout, beneath the navigator.
 */
export function WelcomeGate({ step }: { step: number | null }) {
  const navigation = useRootNavigationState();
  const ready = Boolean(navigation?.key);

  useEffect(() => {
    if (!ready || decided) return;
    decided = true;
    if (step === null) return;
    router.push(
      step > 0
        ? { pathname: "/welcome", params: { step: String(step) } }
        : "/welcome",
    );
  }, [ready, step]);

  return null;
}

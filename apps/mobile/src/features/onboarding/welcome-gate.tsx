import { router, useRootNavigationState } from "expo-router";
import { useEffect } from "react";
import { welcomeStartStep } from "./store";

let decided = false;

/**
 * Opens the welcome once per launch when it is due: on a first run, and again
 * on the location step alone when location was never decided. Renders
 * nothing. Mount once inside the root layout, beneath the navigator.
 */
export function WelcomeGate() {
  const navigation = useRootNavigationState();
  const ready = Boolean(navigation?.key);

  useEffect(() => {
    if (!ready || decided) return;
    decided = true;
    void welcomeStartStep().then((step) => {
      if (step === null) return;
      router.push(
        step > 0
          ? { pathname: "/welcome", params: { step: String(step) } }
          : "/welcome",
      );
    });
  }, [ready]);

  return null;
}

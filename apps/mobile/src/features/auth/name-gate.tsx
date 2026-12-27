import { router, useRootNavigationState, useSegments } from "expo-router";
import { useEffect } from "react";
import { needsName, useMe } from "./session";

/**
 * Keeps a member with a blank display name on the name step, on a cold start
 * with a stored session as much as right after sign-up. Mount once, inside the
 * root layout. The sign-in flow itself goes to the step directly.
 */
export function NameGate() {
  const { me, isPending } = useMe();
  const navigation = useRootNavigationState();
  const segments = useSegments();
  const inSignIn = segments[0] === "sign-in";

  useEffect(() => {
    if (!navigation?.key || isPending || inSignIn) return;
    if (needsName(me)) router.push("/sign-in/profile");
  }, [navigation?.key, isPending, inSignIn, me]);

  return null;
}

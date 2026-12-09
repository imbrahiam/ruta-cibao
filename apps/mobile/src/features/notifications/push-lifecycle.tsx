import * as Notifications from "expo-notifications";
import { useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";
import { useMe } from "@/features/auth/session";
import {
  hasAskedForPush,
  markAskedForPush,
  registerPush,
  resyncPush,
} from "./push";

/**
 * When native push is asked for and kept in step, at the moments native does:
 *
 * - Right after a sign-in, never on a plain launch. iOS asks at each sign-in
 *   (the system remembers the answer); Android asks once per install.
 * - On every signed-in launch and each return to the foreground it re-checks
 *   the permission and re-binds the device, and unbinds it if the permission
 *   was revoked.
 * - When the system rotates the token it binds the new one.
 *
 * Mount once, inside the root layout.
 */
export function PushLifecycle() {
  const { signedIn, isPending } = useMe();
  const seenSignedOut = useRef(false);

  useEffect(() => {
    if (isPending) return;
    if (!signedIn) {
      seenSignedOut.current = true;
      return;
    }
    const justSignedIn = seenSignedOut.current;
    seenSignedOut.current = false;
    void (async () => {
      const ask =
        justSignedIn &&
        (Platform.OS === "ios" ||
          (Platform.OS === "android" && !(await hasAskedForPush())));
      if (ask) await markAskedForPush();
      await registerPush(ask);
    })();
  }, [signedIn, isPending]);

  useEffect(() => {
    if (!signedIn) return;
    const state = AppState.addEventListener("change", (next) => {
      if (next === "active") void resyncPush();
    });
    // Must not fetch a token inside this listener: it would fire it again.
    const token = Notifications.addPushTokenListener((rotated) => {
      if (typeof rotated.data === "string") {
        void registerPush(false, rotated.data);
      }
    });
    return () => {
      state.remove();
      token.remove();
    };
  }, [signedIn]);

  return null;
}

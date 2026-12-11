import * as Notifications from "expo-notifications";
import { useEffect } from "react";
import { AppState } from "react-native";
import { useMe } from "@/features/auth/session";
import { registerPush } from "./push";

/**
 * Keeps native push in step for a signed-in member, without ever asking: the
 * system prompt comes only from `NotificationsPrompt` (after something was
 * sent) or the notification settings.
 *
 * - On every signed-in launch and each return to the foreground it re-checks
 *   the permission and re-binds the device, and unbinds it if the permission
 *   was revoked.
 * - When the system rotates the token it binds the new one.
 *
 * Mount once, inside the root layout.
 */
export function PushLifecycle() {
  const { signedIn, isPending } = useMe();

  useEffect(() => {
    if (isPending || !signedIn) return;
    void registerPush();
  }, [signedIn, isPending]);

  useEffect(() => {
    if (!signedIn) return;
    const state = AppState.addEventListener("change", (next) => {
      if (next === "active") void registerPush();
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

import { useEffect } from "react";
import { PushLifecycle } from "@/features/notifications/push-lifecycle";
import { NotificationResponseListener } from "@/features/notifications/response-listener";
import { registerOfflineSync } from "@/features/offline/sync-task";
import { LinkRouter } from "@/lib/link-router";
import { NameGate } from "./name-gate";

/**
 * Everything that listens for the app as a whole and renders nothing: link
 * and notification taps, push registration, the blocking name step. Mount once
 * inside the root layout, beneath the providers and the navigator.
 */
export function AppListeners() {
  useEffect(() => {
    void registerOfflineSync();
  }, []);

  return (
    <>
      <NotificationResponseListener />
      <LinkRouter />
      <NameGate />
      <PushLifecycle />
    </>
  );
}

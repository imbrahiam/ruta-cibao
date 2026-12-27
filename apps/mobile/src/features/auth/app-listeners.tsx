import { useEffect } from "react";
import { useTranslations } from "use-intl";
import { PushLifecycle } from "@/features/notifications/push-lifecycle";
import { NotificationResponseListener } from "@/features/notifications/response-listener";
import { ensureOutboxWatchers } from "@/features/offline/outbox";
import { registerOfflineSync } from "@/features/offline/sync-task";
import { onSessionExpired } from "@/lib/auth";
import { LinkRouter } from "@/lib/link-router";
import { useToast } from "@/ui/toast";
import { NameGate } from "./name-gate";

/** Says so when the server ends the session, instead of signing out in silence. */
function SessionExpiredToast() {
  const t = useTranslations("auth");
  const toast = useToast();

  useEffect(() => {
    const stop = onSessionExpired(() =>
      toast.show({ title: t("sessionExpired"), tone: "info" }),
    );
    return () => {
      stop();
    };
  }, [t, toast]);

  return null;
}

/**
 * Everything that listens for the app as a whole and renders nothing: link
 * and notification taps, push registration, the blocking name step, the
 * session ending, the outbox sending when the signal returns. Mount once
 * inside the root layout, beneath the providers and the navigator.
 */
export function AppListeners() {
  useEffect(() => {
    void registerOfflineSync();
    ensureOutboxWatchers();
  }, []);

  return (
    <>
      <NotificationResponseListener />
      <LinkRouter />
      <NameGate />
      <PushLifecycle />
      <SessionExpiredToast />
    </>
  );
}

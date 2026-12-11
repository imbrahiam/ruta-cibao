import * as Notifications from "expo-notifications";
import { useEffect } from "react";
import { orpc } from "@/lib/api";
import { acceptLink } from "@/lib/deep-links";
import { queryClient } from "@/lib/query";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

let lastHandled: string | undefined;

/**
 * The `href` the server put in the payload. APNs top-level keys arrive in the
 * push trigger's payload on iOS; FCM data arrives in the content data and the
 * remote message on Android.
 */
function hrefOf(notification: Notifications.Notification): string | null {
  const { content, trigger } = notification.request;
  const candidates: unknown[] = [content.data?.href];
  if (trigger && "type" in trigger && trigger.type === "push") {
    candidates.push(trigger.payload?.href, trigger.remoteMessage?.data?.href);
  }
  const found = candidates.find((value) => typeof value === "string");
  return typeof found === "string" ? found : null;
}

/**
 * Taps and foreground arrivals. A tap, cold start included, goes through the
 * same link parser as every other link; a missing or unreadable `href` opens
 * Notificaciones (the `/contributions` target). A push that arrives while the
 * app is open refreshes the inbox.
 */
export function NotificationResponseListener() {
  useEffect(() => {
    let active = true;
    function handle(response: Notifications.NotificationResponse | null) {
      if (!active || !response) return;
      const key = `${response.notification.request.identifier}:${response.actionIdentifier}`;
      if (lastHandled === key) return;
      lastHandled = key;
      const href = hrefOf(response.notification);
      if (!acceptLink(href)) acceptLink("/contributions");
      Notifications.clearLastNotificationResponse();
    }
    const tapped =
      Notifications.addNotificationResponseReceivedListener(handle);
    const received = Notifications.addNotificationReceivedListener(() => {
      void queryClient.invalidateQueries({
        queryKey: orpc.notifications.list.key(),
      });
    });
    void Notifications.getLastNotificationResponseAsync()
      .then(handle)
      .catch(() => undefined); // expected: a stale notification response is ignored.
    return () => {
      active = false;
      tapped.remove();
      received.remove();
    };
  }, []);

  return null;
}

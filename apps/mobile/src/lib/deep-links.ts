import { type AppTarget, parseAppTarget } from "@ruta/shared/app-target";
import { useSyncExternalStore } from "react";
import { APP_SCHEME, LINK_HOSTS } from "./config";

/** A link the app has accepted and not yet shown. */
export type PendingLink = { id: number; target: AppTarget };

let serial = 0;
let pending: PendingLink | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

/**
 * Reads a link, a path or a notification `href` into a target, with the same
 * rules as the native `AppTarget.parse`: a bare path, `<scheme>://s/...`, or an
 * https/http URL on one of this build's own hosts, whose query and fragment
 * are ignored. Anything else is not ours.
 */
function parseIncomingLink(href: string): AppTarget | null {
  const schemePrefix = `${APP_SCHEME}://`;
  if (href.startsWith(schemePrefix)) {
    if (/[?#\\\s]/.test(href)) return null;
    return parseAppTarget(`/${href.slice(schemePrefix.length)}`);
  }
  if (/^https?:\/\//i.test(href)) {
    // A shared link often comes back with tracking added (`?fbclid=`,
    // `utm_*`, a fragment): on our own hosts only the path names the target.
    try {
      const url = new URL(href);
      if (!LINK_HOSTS.includes(url.host) || url.username || url.password)
        return null;
      return parseAppTarget(url.pathname);
    } catch {
      return null;
    }
  }
  return parseAppTarget(href);
}

/**
 * Accepts a link as the one pending target. Every accepted opening gets a new
 * id, so the same URL twice still navigates. Returns whether it was accepted.
 */
export function acceptLink(href: string | null | undefined): boolean {
  const target = href ? parseIncomingLink(href) : null;
  if (!target) return false;
  pending = { id: ++serial, target };
  emit();
  return true;
}

/** Marks a pending link as shown; a newer one that arrived meanwhile stays. */
export function consumeLink(id: number): void {
  if (pending?.id !== id) return;
  pending = null;
  emit();
}

/** The link waiting to be shown, if any. The router consumes it once. */
export function usePendingLink(): PendingLink | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => pending,
    () => null,
  );
}

/**
 * For `src/app/+native-intent.tsx`: routes every link the system hands the app
 * (cold start included) through the pending store, then lands on the root so
 * expo-router does not also navigate to it. A link the app does not accept
 * lands on the root too: a system link never opens an internal screen (a
 * sheet that needs in-memory state would open empty).
 */
export function redirectSystemLink(path: string): string {
  if (isLegacyInbox(path)) return NOTIFICATIONS;
  acceptLink(path);
  return "/";
}

/** Declared by `app/notifications.tsx`. */
const NOTIFICATIONS = "/notifications";

/**
 * The old inbox link, `/contributions?section=inbox`, now Notificaciones.
 * Navigating to it (not pushing) keeps one copy if it is already open.
 */
function isLegacyInbox(link: string): boolean {
  const schemePrefix = `${APP_SCHEME}://`;
  const path = link.startsWith(schemePrefix)
    ? `/${link.slice(schemePrefix.length)}`
    : link.replace(/^https?:\/\/[^/?#]+/i, "");
  return /^\/contributions\/?\?(?:[^#]*&)?section=inbox(?:[&#]|$)/.test(path);
}

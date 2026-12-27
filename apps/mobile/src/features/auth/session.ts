import { type QueryClient, useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { useCallback } from "react";
import {
  forgetPushRegistration,
  unregisterPush,
} from "@/features/notifications/push";
import { clearDrafts } from "@/features/offline/drafts";
import { isNetworkError } from "@/features/offline/fallback";
import { api, orpc } from "@/lib/api";
import { authClient, clearStoredSession, onSessionExpired } from "@/lib/auth";
import { queryClient as defaultQueryClient } from "@/lib/query";

/** The last answer to `me.get`, so a member without signal stays a member. */
export const LAST_VIEWER_KEY = "auth.last-viewer";

class KeychainUnreadable extends Error {}

function cookieReadable(): Promise<boolean> {
  return authClient.getCookie().then(
    () => true,
    () => false,
  );
}

/** Who is using the app, from the server's point of view (`me.get`). */
export function useMe() {
  const session = authClient.useSession();
  const me = useQuery({
    queryKey: orpc.me.get.queryKey(),
    queryFn: async () => {
      try {
        const viewer = await api.me.get();
        if (viewer.kind === "anonymous" && !(await cookieReadable())) {
          // The call went out without a cookie because the keychain could not
          // be read: that answer says nothing about the session.
          throw new KeychainUnreadable();
        }
        await SecureStore.setItemAsync(
          LAST_VIEWER_KEY,
          JSON.stringify(viewer),
        ).catch(() => undefined); // expected: caching the last viewer is best effort.
        return viewer;
      } catch (error) {
        // No answer is not "signed out": keep who the person was, as long as
        // the session cookie is still on the device.
        const unreadable = error instanceof KeychainUnreadable;
        const last =
          unreadable || isNetworkError(error)
            ? await SecureStore.getItemAsync(LAST_VIEWER_KEY).catch(() => null)
            : null;
        if (last && (unreadable || (await authClient.getCookie()))) {
          return JSON.parse(last) as Awaited<ReturnType<typeof api.me.get>>;
        }
        throw error;
      }
    },
    enabled: !session.isPending,
  });
  return {
    me: me.data,
    signedIn: me.data?.kind === "member",
    isPending: session.isPending || me.isPending,
    refetch: me.refetch,
  };
}

/** A member whose display name is still blank must name themselves first. */
export function needsName(me: ReturnType<typeof useMe>["me"]): boolean {
  return me?.kind === "member" && (me.displayName ?? "").trim() === "";
}

/** What a signed-out person wanted to do; run once sign-in ends with an account. */
let wanted: (() => void) | null = null;

/**
 * Runs `action` for a member; otherwise opens sign-in and remembers the wish.
 * When sign-in closes with an account the action runs once, so the form the
 * person tapped opens; closed without one, the wish is dropped. The screen
 * stays where it is, so whatever was typed survives the detour.
 */
export function useMemberAction() {
  const { signedIn } = useMe();
  return useCallback(
    (action: () => void) => {
      if (signedIn) {
        action();
        return;
      }
      wanted = action;
      router.push("/sign-in");
    },
    [signedIn],
  );
}

/** Sign-in was dismissed on purpose: forget what the person wanted. */
export function dropWantedAction() {
  wanted = null;
}

/** Called when the sign-in modal has closed: resume the wish or drop it. */
export function finishSignIn(client: QueryClient = defaultQueryClient) {
  const action = wanted;
  wanted = null;
  const viewer = client.getQueryData(orpc.me.get.queryKey());
  if (action && viewer?.kind === "member" && !needsName(viewer)) {
    setTimeout(action, 150);
  }
}

/** Leaves the sign-in modal, wherever in its steps the person is. */
export function closeSignIn() {
  router.dismissAll();
  router.back();
}

// The server rejected the stored session: every screen goes signed out at once.
onSessionExpired(() => {
  SecureStore.deleteItemAsync(LAST_VIEWER_KEY).catch(() => undefined); // expected: the key may already be absent.
  forgetPushRegistration();
  void defaultQueryClient.resetQueries();
});

/**
 * Unbinds native push while the session cookie is still valid, signs out of
 * Better Auth, clears the local session whatever the server said, forgets
 * half-typed forms, and resets TanStack Query observers so no private data
 * lingers.
 */
export async function signOutLocally(
  client: QueryClient = defaultQueryClient,
): Promise<void> {
  try {
    await unregisterPush().catch(() => undefined); // expected: a remote unregister must not block sign-out.
    await authClient.signOut().catch(() => undefined); // expected: local sign-out completes even if the request fails.
    await clearStoredSession();
    await SecureStore.deleteItemAsync(LAST_VIEWER_KEY).catch(() => undefined); // expected: the key may already be absent.
  } finally {
    clearDrafts();
    await client.resetQueries();
  }
}

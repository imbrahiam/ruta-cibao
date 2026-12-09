import { expoClient } from "@better-auth/expo/client";
import { emailOTPClient, phoneNumberClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import * as SecureStore from "expo-secure-store";
import { API_ORIGIN, APP_ORIGIN, APP_SCHEME } from "./config";

const STORAGE_PREFIX = "rutacibao";

/**
 * Readable after the first unlock so the background outbox task can run
 * signed in, and never migrated to another phone: a restored backup starts
 * signed out (the native keychain class). Android ignores the option.
 */
const SESSION_STORAGE: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

const sessionStorage = {
  getItem: (key: string) => SecureStore.getItem(key, SESSION_STORAGE),
  getItemAsync: (key: string) => SecureStore.getItemAsync(key, SESSION_STORAGE),
  setItem: (key: string, value: string) =>
    SecureStore.setItem(key, value, SESSION_STORAGE),
  setItemAsync: (key: string, value: string) =>
    SecureStore.setItemAsync(key, value, SESSION_STORAGE),
};

/**
 * `fetch` for every request that carries the session. The server no longer
 * runs Better Auth's Expo plugin, which used to turn `expo-origin` into
 * `Origin`, so the app sends `Origin: <scheme>://` itself, as the native apps
 * do. Better Auth only accepts cookie-bearing POSTs from a trusted origin.
 *
 * A 401 on a read that carried the session means the server no longer knows
 * it (expired, revoked): the session is dropped so every screen shows its
 * signed-out state at once. A 401 on a write is a wrong code or a mismatched
 * account and leaves the session alone.
 */
export async function sessionFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const headers = new Headers(
    init?.headers ?? (input instanceof Request ? input.headers : undefined),
  );
  headers.set("Origin", APP_ORIGIN);
  const response = await fetch(input, { ...init, headers });
  if (response.status === 401 && isSessionRead(input, init)) {
    const sent = headers.get("cookie");
    if (sent) void expireSession(sent);
  }
  return response;
}

function isSessionRead(input: RequestInfo | URL, init?: RequestInit): boolean {
  const url = typeof input === "string" ? input : String(input);
  const method = (
    init?.method ?? (input instanceof Request ? input.method : "GET")
  ).toUpperCase();
  if (method === "GET") return /\/api\/auth\/get-session(?:\?|$)/.test(url);
  // oRPC calls are all POSTs; `me.get` is the read that probes the session.
  return /\/api\/rpc\/me\/get(?:\?|$)/.test(url);
}

const expiredListeners = new Set<() => void>();

/** Runs `listener` when the server rejects the stored session. */
export function onSessionExpired(listener: () => void): () => void {
  expiredListeners.add(listener);
  return () => expiredListeners.delete(listener);
}

async function expireSession(sentCookie: string): Promise<void> {
  // The cookie may have been replaced (a new sign-in) while the request was in
  // flight; only the session that was rejected is dropped.
  if ((await authClient.getCookie()) !== sentCookie) return;
  await clearStoredSession();
  for (const listener of expiredListeners) listener();
}

/** Forgets the stored cookie and cached session, and tells `useSession`. */
export async function clearStoredSession(): Promise<void> {
  await Promise.all([
    sessionStorage.setItemAsync(`${STORAGE_PREFIX}_cookie`, "{}"),
    sessionStorage.setItemAsync(`${STORAGE_PREFIX}_session_data`, "{}"),
  ]).catch(() => undefined); // expected: nothing to clear if the keychain is unavailable.
  authClient.$store.notify("$sessionSignal");
}

/**
 * Sessions live in the device keychain. `@better-auth/expo`'s client keeps the
 * cookie there; it works without the server plugin because it only reads
 * `Set-Cookie` and writes the `Cookie` header.
 */
export const authClient = createAuthClient({
  baseURL: API_ORIGIN,
  fetchOptions: { customFetchImpl: sessionFetch },
  plugins: [
    expoClient({
      scheme: APP_SCHEME,
      storagePrefix: STORAGE_PREFIX,
      storage: sessionStorage,
    }),
    phoneNumberClient(),
    emailOTPClient(),
  ],
});

/** The `Cookie` header to send with an API request, or nothing when signed out. */
export async function sessionHeaders(): Promise<Record<string, string>> {
  const cookie = await authClient.getCookie();
  return cookie ? { cookie } : {};
}

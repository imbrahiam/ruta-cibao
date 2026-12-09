import es from "@ruta/shared/messages/es.json";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { api } from "@/lib/api";
import { requestId } from "@/lib/ids";

/**
 * Native push, the way the server expects it: the raw APNs device token (hex)
 * on iOS and the FCM registration token on Android, sent to
 * `notifications.subscribeNativePush`. The server talks to APNs and FCM itself,
 * never to Expo's push service, so an Expo push token would be refused.
 */

/** Matches `channel_id` in the server's FCM payload. */
export const ANDROID_CHANNEL = "notifications";

const INSTALLATION_KEY = "notifications.installation-id";
const TOKEN_KEY = "notifications.token";
const BIND_KEY = "notifications.bind";
const UNBIND_KEY = "notifications.unbind";
const ASKED_KEY = "notifications.asked";

let installation: Promise<string> | undefined;
let working: Promise<boolean> | undefined;

/** Stable across sessions and account switches; never an account identifier. */
async function installationId(): Promise<string> {
  installation ??= (async () => {
    const saved = await SecureStore.getItemAsync(INSTALLATION_KEY);
    if (saved) return saved;
    const id = requestId();
    await SecureStore.setItemAsync(INSTALLATION_KEY, id);
    return id;
  })().catch((error: unknown) => {
    installation = undefined;
    throw error;
  });
  return installation;
}

export function permissionGranted(
  permission: Notifications.NotificationPermissionsStatus,
): boolean {
  return (
    permission.granted ||
    permission.ios?.status ===
      Notifications.IosAuthorizationStatus.PROVISIONAL ||
    permission.ios?.status === Notifications.IosAuthorizationStatus.EPHEMERAL
  );
}

const platform = (): "ios" | "android" | null =>
  Platform.OS === "ios" || Platform.OS === "android" ? Platform.OS : null;

/** Registers the Android channel the server's payloads name. Idempotent. */
export async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL, {
    name: es.notifications.title,
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

type Bind = { requestId: string; token: string };

/** A bind or unbind keeps its request id until it succeeds, so a retry is idempotent. */
async function bindFor(token: string): Promise<Bind> {
  const saved = await SecureStore.getItemAsync(BIND_KEY);
  if (saved) {
    try {
      const parsed = JSON.parse(saved) as Bind;
      if (parsed.token === token && parsed.requestId) return parsed;
    } catch {
      // expected: a damaged record is replaced below.
    }
  }
  const bind = { requestId: requestId(), token };
  await SecureStore.setItemAsync(BIND_KEY, JSON.stringify(bind));
  return bind;
}

async function readDeviceToken(): Promise<string | null> {
  try {
    const token = await Notifications.getDevicePushTokenAsync();
    return typeof token.data === "string" && token.data ? token.data : null;
  } catch {
    // Android without Firebase configuration, or no Play services: push is
    // simply unavailable on this install and the inbox still works.
    return null;
  }
}

/**
 * Binds this device to the signed-in member. Asks the system for permission
 * only when `askPermission` is true (right after sign-in, or when the person
 * switches notifications on). `knownToken` is a token the system just handed
 * over, so it is not fetched again. Returns whether the server has the device.
 */
export function registerPush(
  askPermission = false,
  knownToken?: string,
): Promise<boolean> {
  if (!platform()) return Promise.resolve(false);
  working ??= bind(askPermission, knownToken).finally(() => {
    working = undefined;
  });
  return working;
}

async function bind(
  askPermission: boolean,
  knownToken?: string,
): Promise<boolean> {
  try {
    await ensureAndroidChannel();
    let permission = await Notifications.getPermissionsAsync();
    if (
      askPermission &&
      !permissionGranted(permission) &&
      permission.canAskAgain &&
      permission.status === "undetermined"
    ) {
      permission = await Notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowSound: true, allowBadge: true },
      });
    }
    if (!permissionGranted(permission)) {
      // Permission revoked in system settings: the server stops sending.
      if (await SecureStore.getItemAsync(TOKEN_KEY)) await unbind();
      return false;
    }
    const token = knownToken ?? (await readDeviceToken());
    const os = platform();
    if (!token || !os) return false;
    const attempt = await bindFor(token);
    const result = await api.notifications.subscribeNativePush({
      requestId: attempt.requestId,
      installationId: await installationId(),
      platform: os,
      token,
    });
    await SecureStore.setItemAsync(TOKEN_KEY, token);
    await SecureStore.deleteItemAsync(BIND_KEY);
    return result.enabled;
  } catch {
    // Offline or signed out: the bind is retried on the next launch or foreground.
    return false;
  }
}

async function unbind(): Promise<void> {
  const id = await SecureStore.getItemAsync(INSTALLATION_KEY);
  if (!id) return;
  const pending = await SecureStore.getItemAsync(UNBIND_KEY);
  const request = pending ?? requestId();
  if (!pending) await SecureStore.setItemAsync(UNBIND_KEY, request);
  await api.notifications.unsubscribeNativePush({
    requestId: request,
    installationId: id,
  });
  await forgetPushRegistration();
}

/**
 * Re-binds on every signed-in launch and foreground, so a failed bind is
 * retried and a token the system rotated reaches the server. Never asks.
 */
export function resyncPush(): Promise<boolean> {
  return registerPush(false);
}

/** Drops what is stored locally about the binding (not the installation id). */
export async function forgetPushRegistration(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(TOKEN_KEY),
    SecureStore.deleteItemAsync(BIND_KEY),
    SecureStore.deleteItemAsync(UNBIND_KEY),
  ]).catch(() => undefined); // expected: the keys may already be absent.
}

/**
 * Whether this install has already asked for notification permission after a
 * sign-in. Android asks once per install; iOS asks at each sign-in and lets the
 * system remember the answer.
 */
export async function hasAskedForPush(): Promise<boolean> {
  return (await SecureStore.getItemAsync(ASKED_KEY)) !== null;
}

export async function markAskedForPush(): Promise<void> {
  await SecureStore.setItemAsync(ASKED_KEY, "1");
}

/**
 * Call before signing out, while the session cookie is still valid: unbinds
 * the device on the server, then releases the OS registration and clears what
 * the app already put in the notification tray.
 */
export async function unregisterPush(): Promise<void> {
  try {
    await working;
    if (await SecureStore.getItemAsync(TOKEN_KEY)) await unbind();
  } finally {
    await forgetPushRegistration();
    await Notifications.unregisterForNotificationsAsync().catch(
      () => undefined, // expected: not registered, or unsupported on this platform.
    );
    await Notifications.dismissAllNotificationsAsync().catch(() => undefined); // expected: nothing to dismiss.
  }
}

/**
 * Kept so contribution forms that still call it compile. Native asks for
 * permission after sign-in, never after a contribution; this only resyncs.
 */
export async function askForPushAfterContribution(): Promise<void> {
  await resyncPush();
}

import { useEffect, useState, useSyncExternalStore } from "react";
import { transportProblem } from "@/features/offline/transport";
import { authClient } from "@/lib/auth";
import { type SignInErrorKey, signInErrorKey } from "./errors";

export type SignInMethod = "phone" | "email";

/** The server's one-time codes live ten minutes (`expiresIn: 600`). */
const CODE_LIFETIME_MS = 10 * 60_000;
/** A successful send, and a refusal that names no wait, hold the address a minute. */
const DEFAULT_WAIT_SECONDS = 60;

type AddressState = { waitUntil: number; liveUntil: number };

/**
 * Waits and live codes are kept per address, so another address can ask
 * immediately and coming back to the first one brings its wait back.
 */
const addresses = new Map<string, AddressState>();
const listeners = new Set<() => void>();
let version = 0;

const keyOf = (method: SignInMethod, destination: string) =>
  `${method}:${destination}`;

function update(key: string, patch: Partial<AddressState>) {
  const previous = addresses.get(key) ?? { waitUntil: 0, liveUntil: 0 };
  addresses.set(key, { ...previous, ...patch });
  version += 1;
  for (const listener of listeners) listener();
}

type RequestResult = { ok: true } | { ok: false; error: SignInErrorKey };

/**
 * Asks for a code. A refusal for rate limiting reads the wait the server puts
 * in the body (`retryAfter`) and applies it to this address only.
 */
export async function requestCode(
  method: SignInMethod,
  destination: string,
): Promise<RequestResult> {
  const key = keyOf(method, destination);
  const send = () =>
    method === "phone"
      ? authClient.phoneNumber.sendOtp({ phoneNumber: destination })
      : authClient.emailOtp.sendVerificationOtp({
          email: destination,
          type: "sign-in",
        });
  let result: Awaited<ReturnType<typeof send>>;
  try {
    result = await send();
  } catch (caught) {
    // expected: no answer (offline, server down). The client throws instead
    // of returning an error, and a caller left waiting would never release.
    const problem = await transportProblem(caught);
    return {
      ok: false,
      error:
        problem === "offline"
          ? "sendOffline"
          : problem === "serverDown"
            ? "sendServerDown"
            : "sendFailed",
    };
  }
  const now = Date.now();
  if (!result.error) {
    update(key, {
      waitUntil: now + DEFAULT_WAIT_SECONDS * 1_000,
      liveUntil: now + CODE_LIFETIME_MS,
    });
    return { ok: true };
  }
  const error = result.error as { code?: string; status?: number } & {
    retryAfter?: unknown;
  };
  const reason = signInErrorKey(error);
  if (reason === "rateLimited") {
    const seconds =
      typeof error.retryAfter === "number" && error.retryAfter > 0
        ? Math.ceil(error.retryAfter)
        : DEFAULT_WAIT_SECONDS;
    update(key, { waitUntil: now + seconds * 1_000 });
  }
  return { ok: false, error: reason };
}

/** An expired, exhausted or used code frees the address to ask for a new one. */
export function markCodeSpent(method: SignInMethod, destination: string) {
  update(keyOf(method, destination), { liveUntil: 0, waitUntil: 0 });
}

/**
 * What the sign-in screens show for one address: seconds left before another
 * code may be requested (rounded up), and whether a code already sent is still
 * good, so the primary action can say "use the code I have".
 */
export function useCodeState(
  method: SignInMethod,
  destination: string,
): { waitSeconds: number; codeLive: boolean } {
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => version,
    () => 0,
  );
  const [now, setNow] = useState(Date.now);
  const state = addresses.get(keyOf(method, destination));
  const waiting = (state?.waitUntil ?? 0) > now;
  const live = (state?.liveUntil ?? 0) > now;

  useEffect(() => {
    setNow(Date.now());
    if (!waiting && !live) return;
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [waiting, live]);

  return {
    waitSeconds: waiting
      ? Math.ceil(((state?.waitUntil ?? 0) - now) / 1_000)
      : 0,
    codeLive: live,
  };
}

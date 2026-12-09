import { randomUUID } from "expo-crypto";

/**
 * A v4 UUID for idempotent requests. The native app keeps the same id across
 * retries of one action, so the server applies it once.
 */
export function requestId(): string {
  return randomUUID();
}

/** API image paths can be relative to the server. */
export function mediaUrl(path: string, origin: string): string {
  return /^https?:\/\//.test(path)
    ? path
    : `${origin}${path.startsWith("/") ? "" : "/"}${path}`;
}

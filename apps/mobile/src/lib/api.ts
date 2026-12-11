import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import type { ApiInputs, ApiOutputs } from "@ruta/contracts";
import { type ApiClient, createApiClient } from "@ruta/contracts/client";
import { authClient, sessionFetch } from "./auth";
import { API_ORIGIN } from "./config";

/**
 * A typed API client that carries the session cookie from the keychain and the
 * app's `Origin`, plus any extra headers (`x-expected-user-id` for queued
 * writes). Signed out, it carries no cookie and public procedures still answer.
 */
export function createSessionApiClient(
  extra?: () => Promise<Record<string, string>> | Record<string, string>,
): ApiClient {
  return createApiClient({
    origin: API_ORIGIN,
    fetch: sessionFetch as typeof globalThis.fetch,
    headers: async (): Promise<Record<string, string>> => {
      // An unreadable keychain (locked, or a build without its entitlement)
      // must not fail every call: the request goes out signed out, public
      // procedures still answer and member ones say so.
      const cookie = await authClient.getCookie().catch(() => "");
      return { ...(cookie ? { cookie } : {}), ...(await extra?.()) };
    },
  });
}

/** The typed Ruta Cibao API. */
export const api = createSessionApiClient();

/** TanStack Query helpers: `orpc.places.detail.queryOptions({ input })`. */
export const orpc = createTanstackQueryUtils(api);

export type { ApiInputs, ApiOutputs };

import {
  focusManager,
  onlineManager,
  QueryCache,
  QueryClient,
} from "@tanstack/react-query";
import * as Network from "expo-network";
import { AppState, Platform } from "react-native";
import { isNetworkError } from "@/features/offline/fallback";
import { createServerRecovery } from "./server-recovery";

/** No answer at all, or the server (or its proxy) failing rather than refusing. */
function isUnreachable(error: unknown): boolean {
  const status = (error as { status?: number } | null)?.status;
  return isNetworkError(error) || (typeof status === "number" && status >= 500);
}

const recovery = createServerRecovery(isUnreachable);

/**
 * Server state. Queries refetch when the app returns to the foreground, when
 * the connection comes back, and when the server answers again after it was
 * down (the connection never dropped, so nothing else would tell them): that
 * is what "always current" means on a phone.
 */
export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error) => recovery.failed(error),
    onSuccess: (data) => {
      if (!recovery.answered(data)) return;
      void queryClient.refetchQueries({
        type: "active",
        predicate: (query) => query.state.status === "error",
      });
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 10 * 60_000,
      retry: (count, error) => count < 2 && !isClientError(error),
    },
    mutations: { retry: false },
  },
});

function isClientError(error: unknown): boolean {
  const status = (error as { status?: number } | null)?.status;
  return typeof status === "number" && status >= 400 && status < 500;
}

let wired = false;

/** Connects TanStack Query to the app lifecycle and the network. Idempotent. */
export function wireQueryLifecycle() {
  if (wired) return;
  wired = true;

  focusManager.setEventListener((setFocused) => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (Platform.OS !== "web") setFocused(state === "active");
    });
    return () => subscription.remove();
  });

  onlineManager.setEventListener((setOnline) => {
    const subscription = Network.addNetworkStateListener((state) => {
      setOnline(
        state.isConnected !== false && state.isInternetReachable !== false,
      );
    });
    return () => subscription.remove();
  });
}

/** What a query has to show, read the same way on every screen. */
export type QueryState = "loading" | "offline" | "error" | "empty" | "ready";

/**
 * Which state a screen draws for a query. Data on hand always wins (a failed
 * refresh keeps the cached rows on screen). With nothing cached, a query that
 * waits for the network (`fetchStatus === "paused"`) is offline, not an
 * endless skeleton. `isEmpty` says when the data counts as nothing to show.
 */
export function queryState<T>(
  query: {
    data: T | undefined;
    isPending: boolean;
    isError: boolean;
    fetchStatus: "fetching" | "paused" | "idle";
  },
  isEmpty?: (data: T) => boolean,
): QueryState {
  if (query.data !== undefined)
    return isEmpty?.(query.data) ? "empty" : "ready";
  if (query.fetchStatus === "paused") return "offline";
  if (query.isError) return "error";
  return "loading";
}

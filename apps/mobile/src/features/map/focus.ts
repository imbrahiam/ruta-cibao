import { useSyncExternalStore } from "react";

/**
 * A request, from anywhere in the app, for the map tab to show one thing or
 * one filter: a place or route picked in search, a stop on a route's page, a
 * traffic report from a notification. The map consumes it once, whenever it
 * is on screen and has the data to resolve it.
 *
 * `ref` is a place's id or slug, a route's id or a report's id.
 */
export type MapRequest =
  | { kind: "place" | "route" | "traffic"; ref: string; at: number }
  | { kind: "category"; ref: string; at: number }
  | { kind: "routes"; at: number };

let current: MapRequest | null = null;
const listeners = new Set<() => void>();

function emit(next: MapRequest | null) {
  current = next;
  for (const listener of listeners) listener();
}

/** Shows a place (id or slug), a route or a traffic report on the map. */
export function focusOnMap(kind: "place" | "route" | "traffic", ref: string) {
  emit({ kind, ref, at: Date.now() });
}

/** Clears the filters and shows one category, or every eco route. */
export function filterMap(
  filter: { kind: "category"; id: string } | { kind: "routes" },
) {
  emit(
    filter.kind === "category"
      ? { kind: "category", ref: filter.id, at: Date.now() }
      : { kind: "routes", at: Date.now() },
  );
}

export function consumeFocusRequest() {
  current = null;
}

export function useFocusRequest(): MapRequest | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
}

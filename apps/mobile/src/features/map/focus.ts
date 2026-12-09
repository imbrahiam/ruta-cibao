import { useCallback, useMemo, useSyncExternalStore } from "react";
import { consumeLink, usePendingLink } from "@/lib/deep-links";

export type MapRequest =
  | { kind: "place" | "route" | "traffic"; ref: string }
  | { kind: "category"; ref: string }
  | { kind: "routes" };

let current: MapRequest | null = null;
const listeners = new Set<() => void>();

function emit(next: MapRequest | null) {
  current = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Compatibility for callers that already navigate separately to the map. */
export function focusOnMap(kind: "place" | "route" | "traffic", ref: string) {
  emit({ kind, ref });
}

export function filterMap(
  request: Extract<MapRequest, { kind: "category" | "routes" }>,
) {
  emit(request);
}

/** A search choice or app link waits until the Map tab is visible. */
export function useMapFocus() {
  const local = useSyncExternalStore(subscribe, () => current);
  const link = usePendingLink();
  const linked = useMemo<MapRequest | null>(() => {
    const target = link?.target;
    if (!target) return null;
    const { kind } = target;
    if (kind !== "place" && kind !== "route" && kind !== "traffic") return null;
    return { kind, ref: target.ref };
  }, [link]);
  const consume = useCallback(() => {
    if (linked && link) consumeLink(link.id);
    if (current === local && local) emit(null);
  }, [link, linked, local]);
  return { request: linked ?? local, consume };
}

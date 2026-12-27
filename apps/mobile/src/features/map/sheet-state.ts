import { useSyncExternalStore } from "react";

/**
 * Whether the map's sheet is up: from a selection until it has slid away,
 * while Mapa is the selected tab. The tab bar steps aside while it is, so the
 * sheet and its actions own the bottom of the screen.
 */
let open = false;
const listeners = new Set<() => void>();

export function setMapSheetOpen(next: boolean): void {
  if (next === open) return;
  open = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const read = () => open;

export function useMapSheetOpen(): boolean {
  return useSyncExternalStore(subscribe, read, read);
}

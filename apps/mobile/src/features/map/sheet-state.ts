import { useSyncExternalStore } from "react";

/**
 * Whether the map's place sheet holds a selection. The tab bar steps aside
 * while it does, so the sheet and its actions own the bottom of the screen.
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

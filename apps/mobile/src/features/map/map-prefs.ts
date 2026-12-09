import Storage from "expo-sqlite/kv-store";
import { useSyncExternalStore } from "react";

const KEY = "map.threeD";

function load(): boolean {
  try {
    return Storage.getItemSync(KEY) === "1";
  } catch {
    return false;
  }
}

let threeD = load();
const listeners = new Set<() => void>();

/** The map in relief (tilted, buildings up), remembered between launches. */
export function setMapThreeD(next: boolean) {
  threeD = next;
  try {
    Storage.setItemSync(KEY, next ? "1" : "0");
  } catch {
    // expected: an unreadable store only loses the preference, not the toggle.
  }
  for (const listener of listeners) listener();
}

export function useMapThreeD(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => threeD,
  );
}

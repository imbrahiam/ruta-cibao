import { PROVINCE_BOUNDS } from "@ruta/shared/geo";
import * as Location from "expo-location";
import { useCallback, useEffect, useSyncExternalStore } from "react";

/**
 * Whether the app may show the person's position, shared by every screen
 * that reads it: a grant on the welcome reaches the map at once. `null` until
 * first read. Nothing here asks on its own: only `request()`, called from an
 * explicit "my location" action, prompts.
 */
let granted: boolean | null = null;
const listeners = new Set<() => void>();

function set(next: boolean) {
  if (next === granted) return;
  granted = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const read = () => granted;

/** Re-reads the permission (after the welcome asked, or when a screen regains focus). */
export function refreshLocationPermission(): void {
  void Location.getForegroundPermissionsAsync()
    .then((status) => set(status.granted))
    .catch(() => undefined); // expected: no location services; the dot stays off.
}

/** The shared permission: `null` while unknown, then whether it is granted. */
export function useLocationGrant(): boolean | null {
  return useSyncExternalStore(subscribe, read, read);
}

export function useLocationPermission() {
  const status = useLocationGrant();

  useEffect(() => {
    refreshLocationPermission();
  }, []);

  const request = useCallback(async () => {
    const result = await Location.requestForegroundPermissionsAsync();
    set(result.granted);
    return result.granted;
  }, []);

  return { granted: status === true, request };
}

function inProvince({
  latitude: lat,
  longitude: lng,
}: Location.LocationObjectCoords) {
  const [west, south, east, north] = PROVINCE_BOUNDS;
  return west <= lng && lng <= east && south <= lat && lat <= north
    ? { lat, lng }
    : null;
}

export async function lastKnownProvincePoint() {
  const position = await Location.getLastKnownPositionAsync();
  return position ? inProvince(position.coords) : null;
}

/** Where the person is now, when that is inside the province. */
export async function currentProvincePoint() {
  const position =
    (await Location.getLastKnownPositionAsync({ maxAge: 120_000 })) ??
    (await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
      // Never Google's own "Precisión de la ubicación" dialog: a wall of text.
      mayShowUserSettingsDialog: false,
    }));
  return inProvince(position.coords);
}

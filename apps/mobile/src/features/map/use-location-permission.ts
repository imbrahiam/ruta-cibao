import { PROVINCE_BOUNDS } from "@ruta/shared/geo";
import * as Location from "expo-location";
import { useCallback, useEffect, useState } from "react";

/**
 * Whether the app may show the person's position. It never asks on its own:
 * only `request()`, called from an explicit "my location" action, prompts.
 */
export function useLocationPermission() {
  const [granted, setGranted] = useState(false);

  useEffect(() => {
    let active = true;
    void Location.getForegroundPermissionsAsync()
      .then((status) => {
        if (active) setGranted(status.granted);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const request = useCallback(async () => {
    const status = await Location.requestForegroundPermissionsAsync();
    setGranted(status.granted);
    return status.granted;
  }, []);

  return { granted, request };
}

export async function lastKnownProvincePoint() {
  const position = await Location.getLastKnownPositionAsync();
  if (!position) return null;

  const { latitude: lat, longitude: lng } = position.coords;
  const [west, south, east, north] = PROVINCE_BOUNDS;
  return west <= lng && lng <= east && south <= lat && lat <= north
    ? { lat, lng }
    : null;
}

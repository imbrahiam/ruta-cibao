import * as Location from "expo-location";
import { useEffect, useRef } from "react";
import {
  type PickedLocation,
  setPickedLocation,
} from "@/features/map/picked-location";

const TIMEOUT_MS = 4000;

/**
 * Fills an empty location from where the phone is, when location was already
 * allowed. It never raises the permission prompt, and gives up after four
 * seconds so a slow fix does not hold the form.
 */
export function useDefaultToCurrentLocation(current: PickedLocation | null) {
  const empty = useRef(true);
  empty.current = current === null;
  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const permission = await Location.getForegroundPermissionsAsync();
        if (!permission.granted) return;
        const position = await Promise.race([
          Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
            mayShowUserSettingsDialog: false,
          }),
          new Promise<null>((resolve) => setTimeout(resolve, TIMEOUT_MS, null)),
        ]);
        if (!alive || !position || !empty.current) return;
        setPickedLocation({
          lng: position.coords.longitude,
          lat: position.coords.latitude,
          municipalityId: null,
          municipalityName: null,
        });
      } catch {
        // expected: no fix is fine, the person marks the point themselves.
      }
    })();
    return () => {
      alive = false;
    };
  }, []);
}

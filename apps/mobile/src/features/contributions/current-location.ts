import { municipalityAt } from "@ruta/shared/boundaries";
import * as Location from "expo-location";
import { useEffect, useRef, useState } from "react";
import { useBoundaries } from "@/features/map/data";
import type { MapPoint } from "@/features/map/geometry";
import {
  type PickedLocation,
  setPickedLocation,
} from "@/features/map/picked-location";

const TIMEOUT_MS = 4000;

/**
 * Fills an empty location from where the phone is, when location was already
 * allowed. It never raises the permission prompt, and gives up after four
 * seconds so a slow fix does not hold the form. The point is kept only when
 * the province's polygons place it in a town: outside the province, or with
 * no polygons to tell, the field stays empty and the person marks it.
 */
export function useDefaultToCurrentLocation(current: PickedLocation | null) {
  const empty = useRef(true);
  empty.current = current === null;
  const boundaries = useBoundaries();
  const [fix, setFix] = useState<MapPoint | null>(null);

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
        if (!alive || !position) return;
        setFix({
          lng: position.coords.longitude,
          lat: position.coords.latitude,
        });
      } catch {
        // expected: no fix is fine, the person marks the point themselves.
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!fix || boundaries.isPending || !empty.current) return;
    const found = municipalityAt(fix, boundaries.data);
    if (found.state !== "inside") return;
    setPickedLocation({
      lng: fix.lng,
      lat: fix.lat,
      municipalityId: found.municipality.id,
      municipalityName: found.municipality.name,
      source: "gps",
    });
  }, [fix, boundaries.isPending, boundaries.data]);
}

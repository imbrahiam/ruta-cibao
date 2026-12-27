import { Platform } from "react-native";
import {
  type MapStyleElement,
  type MapViewProps,
  PROVIDER_DEFAULT,
  PROVIDER_GOOGLE,
} from "react-native-maps";
import { MAP_PROVIDER } from "@/lib/config";
import { mapPalettes, type Scheme } from "@/ui/theme";

export function usesGoogleMaps(): boolean {
  return !(MAP_PROVIDER === "apple" && Platform.OS === "ios");
}

/** MapKit uses its muted system style in place of the Google style JSON. */
export function basemapProps(scheme: Scheme): Partial<MapViewProps> {
  if (!usesGoogleMaps()) {
    return {
      provider: PROVIDER_DEFAULT,
      mapType: "mutedStandard",
      showsPointsOfInterests: false,
      userInterfaceStyle: scheme,
    };
  }
  return {
    provider: PROVIDER_GOOGLE,
    customMapStyle: cachedStyle(scheme),
    mapType: "standard",
  };
}

function paint(color: string, selector: Omit<MapStyleElement, "stylers">) {
  return { ...selector, stylers: [{ color }] };
}

function styleFor(scheme: Scheme): MapStyleElement[] {
  const m = mapPalettes[scheme];
  return [
    paint(m.ground, { elementType: "geometry" }),
    { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
    paint(m.label, { elementType: "labels.text.fill" }),
    paint(m.labelHalo, { elementType: "labels.text.stroke" }),
    paint(m.adminLine, {
      featureType: "administrative",
      elementType: "geometry.stroke",
    }),
    paint(m.labelStrong, {
      featureType: "administrative.locality",
      elementType: "labels.text.fill",
    }),
    {
      featureType: "administrative.land_parcel",
      stylers: [{ visibility: "off" }],
    },
    { featureType: "poi", stylers: [{ visibility: "off" }] },
    {
      featureType: "poi.park",
      elementType: "geometry",
      stylers: [{ visibility: "on" }, { color: m.park }],
    },
    { featureType: "transit", stylers: [{ visibility: "off" }] },
    paint(m.road, { featureType: "road", elementType: "geometry" }),
    paint(m.roadEdge, { featureType: "road", elementType: "geometry.stroke" }),
    paint(m.highway, { featureType: "road.highway" }),
    paint(m.label, {
      featureType: "road.arterial",
      elementType: "labels.text.fill",
    }),
    paint(m.labelMuted, { featureType: "road.local" }),
    paint(m.water, { featureType: "water", elementType: "geometry" }),
    paint(m.waterLabel, {
      featureType: "water",
      elementType: "labels.text.fill",
    }),
  ];
}

const styleCache = new Map<string, MapStyleElement[]>();

/** Same array for the same palette, so the native map does not restyle on
 * every render. */
function cachedStyle(scheme: Scheme): MapStyleElement[] {
  const key = `${scheme}:${JSON.stringify(mapPalettes[scheme])}`;
  let style = styleCache.get(key);
  if (!style) {
    style = styleFor(scheme);
    styleCache.set(key, style);
  }
  return style;
}

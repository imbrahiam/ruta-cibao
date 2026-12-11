import { Flag, Footprints, Goal } from "lucide-react-native";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Polyline } from "react-native-maps";
import Svg, { Polygon } from "react-native-svg";
import { useTranslations } from "use-intl";
import { categoryIcon, Icon } from "@/ui/icon";
import { PIN_TONES, pinTone, TOUCH } from "@/ui/theme";
import { lineCoordinates } from "./geometry";
import type { LngLat } from "./trail-path";
import type { TrailStop } from "./trail-stops";
import { ViewMarker } from "./view-marker";

/**
 * Marker bodies for the map. Plain views the native map snapshots
 * (`tracksViewChanges` only while their look changes), so keep them static.
 * White is fixed in both schemes: on a dark map a dark rim loses the pin.
 */
const WHITE = "#FFFFFF";
const TIP = { width: 8, height: 6 } as const;
/** Room for the shadow and the marker’s touch target. */
const PAD = 5;

/** A pin's view height, for anchoring its point on the spot. */
function pinHeight(diameter: number): number {
  return diameter + TIP.height - 1 + PAD * 2;
}

/** Where a pin of this size touches the ground, as a `Marker` anchor. */
export function pinAnchor(diameter: number) {
  const height = pinHeight(diameter);
  return { x: 0.5, y: (height - PAD) / height } as const;
}

/** A place pin's diameter: larger while it is the one in hand. */
export function placePinSize(selected: boolean): number {
  return selected ? 48 : 34;
}

/** A disc in a tone with a white ring and a short white point. */
function Pin({
  tone,
  diameter,
  children,
}: {
  tone: string;
  diameter: number;
  children: ReactNode;
}) {
  return (
    <View pointerEvents="none" style={styles.pin} collapsable={false}>
      <View
        style={[
          styles.disc,
          {
            width: diameter,
            height: diameter,
            borderRadius: diameter / 2,
            backgroundColor: tone,
          },
        ]}
      >
        {children}
      </View>
      <Svg width={TIP.width} height={TIP.height} style={styles.tip}>
        <Polygon
          points={`0,0 ${TIP.width},0 ${TIP.width / 2},${TIP.height}`}
          fill={WHITE}
        />
      </Svg>
    </View>
  );
}

/** A place: its category glyph, white, on a disc in the category's folded tone. */
export function PlacePin({
  icon,
  color,
  selected = false,
}: {
  icon: string;
  color: string;
  selected?: boolean;
}) {
  const diameter = placePinSize(selected);
  return (
    <Pin tone={pinTone(color)} diameter={diameter}>
      <Icon
        as={categoryIcon(icon)}
        size={Math.round(diameter * 0.5)}
        color={WHITE}
        strokeWidth={2.3}
      />
    </Pin>
  );
}

/** Where an eco route starts: a walker on the trail's green. */
export function RouteStartPin() {
  const diameter = placePinSize(false);
  return (
    <Pin tone={PIN_TONES.trail} diameter={diameter}>
      <Icon as={Footprints} size={17} color={WHITE} strokeWidth={2.3} />
    </Pin>
  );
}

const STOP_DISC = 26;

/**
 * A stop on a route: a white disc ringed in the trail's green with its
 * number, or a green disc with a flag at either end.
 */
export function StopDisc({
  index,
  stop,
  size = STOP_DISC,
}: {
  index: number;
  stop: TrailStop;
  size?: number;
}) {
  const place = stop.kind === "place";
  return (
    <View
      pointerEvents="none"
      style={[
        styles.stop,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: place ? WHITE : PIN_TONES.trail,
          borderColor: place ? PIN_TONES.trail : WHITE,
        },
      ]}
    >
      {place ? (
        <Text
          allowFontScaling={false}
          style={[styles.number, { fontSize: Math.max(14, size * 0.46) }]}
        >
          {index}
        </Text>
      ) : (
        <Icon
          as={stop.kind === "start" ? Flag : Goal}
          size={Math.round(size * 0.5)}
          color={WHITE}
          strokeWidth={2.4}
        />
      )}
    </View>
  );
}

export function RouteMapOverlay({
  path,
  stops,
  onPlace,
  provinceLook,
}: {
  path: readonly LngLat[];
  stops: readonly TrailStop[];
  onPlace: (id: string) => void;
  provinceLook?: string;
}) {
  const t = useTranslations("routes");
  const province = provinceLook !== undefined;
  return (
    <>
      <Polyline
        coordinates={lineCoordinates(path)}
        strokeColor={PIN_TONES.trail}
        strokeWidth={province ? 6 : 5}
        lineCap="round"
        lineJoin="round"
        zIndex={province ? 6 : undefined}
      />
      {stops.map((stop, index) => {
        const placeId = stop.kind === "place" ? stop.placeId : null;
        return (
          <ViewMarker
            key={province ? `${stop.id}-${provinceLook}` : stop.id}
            coordinate={{ latitude: stop.lat, longitude: stop.lng }}
            anchor={{ x: 0.5, y: 0.5 }}
            accessibilityLabel={
              stop.name ?? t(stop.kind === "start" ? "start" : "end")
            }
            tappable={province ? Boolean(placeId) : stop.kind === "place"}
            stopPropagation={province || undefined}
            zIndex={province ? 14 : undefined}
            onPress={() => {
              if (placeId) onPlace(placeId);
            }}
          >
            <View
              collapsable={false}
              pointerEvents="none"
              style={styles.stopTarget}
            >
              <StopDisc index={index} stop={stop} />
            </View>
          </ViewMarker>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  pin: { padding: PAD, alignItems: "center" },
  disc: {
    borderWidth: 2,
    borderColor: WHITE,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000000",
    shadowOpacity: 0.24,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  tip: { marginTop: -1 },
  stopTarget: {
    width: TOUCH,
    height: TOUCH,
    alignItems: "center",
    justifyContent: "center",
  },
  stop: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2.5,
    margin: 3,
    shadowColor: "#000000",
    shadowOpacity: 0.2,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  number: {
    color: PIN_TONES.trail,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
});

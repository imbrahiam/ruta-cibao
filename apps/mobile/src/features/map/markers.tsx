import { Image } from "expo-image";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Polyline } from "react-native-maps";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import Svg, { Polygon } from "react-native-svg";
import { useFormatter, useTranslations } from "use-intl";
import { PhotoFallback, photoUri } from "@/ui/cover-photo";
import { categoryIcon, Icon, type IconName } from "@/ui/icon";
import { PIN_TONES, pinTone, TOUCH, useTheme } from "@/ui/theme";
import { lineCoordinates } from "./geometry";
import type { LngLat } from "./trail-path";
import type { TrailStop } from "./trail-stops";
import { ViewMarker } from "./view-marker";

/**
 * Marker bodies for the map. Plain views the native map snapshots
 * (`tracksViewChanges` only until their photo has loaded), so keep them
 * static once settled. White is fixed in both schemes: on a dark map a dark
 * rim loses the marker.
 */
const WHITE = "#FFFFFF";
/** Room for the shadow and the marker's touch target. */
const PAD = 5;
const TIP = { width: 12, height: 7 } as const;
/** A place's photo, and the size it grows to while it is the one in hand. */
const THUMB = 48;
const THUMB_SELECTED = 64;
/** The pine outline around the selected thumbnail. */
const OUTLINE = 2.5;
const STACK_CARD = 42;
const STACK_STEP = 9;

/** How a place thumbnail is drawn: its size, ring and outline. */
type ThumbLook = { size: number; ring: number; outline: number };

/**
 * Selected grows from 48 to 64 points; with reduced motion it keeps its
 * size and shows the selection by a heavier ring instead.
 */
export function thumbLook(selected: boolean, reduced: boolean): ThumbLook {
  if (!selected) return { size: THUMB, ring: 3, outline: 0 };
  return reduced
    ? { size: THUMB, ring: 5, outline: OUTLINE }
    : { size: THUMB_SELECTED, ring: 4, outline: OUTLINE };
}

/** Where a thumbnail touches the ground, as a `Marker` anchor. */
export function thumbAnchor({ size, outline }: ThumbLook) {
  const height = PAD * 2 + size + outline * 2 + TIP.height - 1;
  return { x: 0.5, y: (height - PAD) / height } as const;
}

/** Whether a stored photo path is worth trying at all. */
export function hasPhoto(url: string | null | undefined): url is string {
  return Boolean(url && /^(\/|https?:\/\/)/.test(url));
}

/**
 * A photo in a rounded square, edge to edge, framed by a thick ring in its
 * tone. Without a photo, or when it fails, the same frame holds a wash of
 * the tone with the category glyph and, for a place, a struck-through
 * camera: a place with no photo yet, never a hidden one.
 */
function ThumbFrame({
  photo,
  tone,
  color,
  icon,
  look,
  missing,
  ringColor,
  onSettled,
}: {
  photo: string | null;
  tone: string;
  color: string;
  icon: IconName;
  look: ThumbLook;
  missing: boolean;
  ringColor?: string;
  onSettled?: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const shown = photo && !failed ? photo : null;
  const corner = Math.round(look.size * 0.3);
  useEffect(() => {
    if (!shown) onSettled?.();
  }, [shown, onSettled]);
  return (
    <View
      style={[
        styles.frame,
        {
          width: look.size,
          height: look.size,
          borderRadius: corner,
          padding: look.ring,
          backgroundColor: ringColor ?? tone,
        },
      ]}
    >
      <View
        style={[
          styles.photo,
          { borderRadius: Math.max(corner - look.ring, 2) },
        ]}
      >
        {shown ? (
          <Image
            source={shown}
            recyclingKey={shown}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            cachePolicy="memory-disk"
            onLoad={onSettled}
            onError={() => setFailed(true)}
            accessible={false}
          />
        ) : (
          <PhotoFallback
            icon={icon}
            color={color}
            missing={missing}
            glyph={Math.round(look.size * 0.4)}
            badge={look.size >= THUMB ? 18 : 16}
          />
        )}
      </View>
    </View>
  );
}

/** A frame standing on a short pointer in its tone, so the spot is exact. */
function Standing({
  look,
  tone,
  outline,
  children,
}: {
  look: ThumbLook;
  tone: string;
  outline: string;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const grow = look.size > THUMB && !reduced;
  const scale = useSharedValue(grow ? THUMB / look.size : 1);
  useEffect(() => {
    if (grow) scale.set(withSpring(1, { duration: 420, dampingRatio: 0.62 }));
  }, [grow, scale]);
  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      collapsable={false}
      style={[styles.standing, animated]}
    >
      <View
        style={
          look.outline
            ? {
                padding: look.outline,
                borderRadius: Math.round(look.size * 0.3) + look.outline,
                backgroundColor: outline,
              }
            : null
        }
      >
        {children}
      </View>
      <Svg width={TIP.width} height={TIP.height} style={styles.tip}>
        <Polygon
          points={`0,0 ${TIP.width},0 ${TIP.width / 2},${TIP.height}`}
          fill={look.outline ? outline : tone}
        />
      </Svg>
    </Animated.View>
  );
}

type MarkerPlace = {
  id: string;
  name: string;
  lng: number;
  lat: number;
  photo: string | null;
  icon: string;
  color: string;
};

/** A place on the map: its photo, framed in its category's tone. */
export function PlaceMarker({
  place,
  selected,
  dimmed,
  onPress,
}: {
  place: MarkerPlace;
  selected: boolean;
  dimmed: boolean;
  onPress: () => void;
}) {
  const t = useTranslations("map");
  const reduced = useReducedMotion();
  const { colors } = useTheme();
  const [settled, setSettled] = useState(false);
  const onSettled = useCallback(() => setSettled(true), []);
  const look = thumbLook(selected, reduced);
  const tone = pinTone(place.color);
  const photo = hasPhoto(place.photo) ? photoUri(place.photo) : null;
  return (
    <ViewMarker
      coordinate={{ latitude: place.lat, longitude: place.lng }}
      anchor={thumbAnchor(look)}
      opacity={dimmed && !selected ? 0.45 : 1}
      zIndex={selected ? 15 : 8}
      accessibilityLabel={photo ? place.name : `${place.name}. ${t("noPhoto")}`}
      stopPropagation
      ready={settled}
      settle={look.size > THUMB ? 600 : undefined}
      onPress={onPress}
    >
      <Standing look={look} tone={tone} outline={colors.accentInk}>
        <ThumbFrame
          photo={photo}
          tone={tone}
          color={place.color}
          icon={categoryIcon(place.icon)}
          look={look}
          missing
          onSettled={onSettled}
        />
      </Standing>
    </ViewMarker>
  );
}

/** Where an eco route starts: the trail's photo, or its walker, in the trail's green. */
export function RouteStartMarker({
  name,
  lng,
  lat,
  photo,
  dimmed,
  onPress,
}: {
  name: string;
  lng: number;
  lat: number;
  photo: string | null | undefined;
  dimmed: boolean;
  onPress: () => void;
}) {
  const [settled, setSettled] = useState(false);
  const onSettled = useCallback(() => setSettled(true), []);
  const look = thumbLook(false, true);
  const uri = hasPhoto(photo) ? photoUri(photo) : null;
  return (
    <ViewMarker
      coordinate={{ latitude: lat, longitude: lng }}
      anchor={thumbAnchor(look)}
      opacity={dimmed ? 0.45 : 1}
      zIndex={7}
      accessibilityLabel={name}
      stopPropagation
      ready={settled}
      onPress={onPress}
    >
      <Standing look={look} tone={PIN_TONES.trail} outline={PIN_TONES.trail}>
        <ThumbFrame
          photo={uri}
          tone={PIN_TONES.trail}
          color={PIN_TONES.trail}
          icon="trail"
          look={look}
          missing={false}
          onSettled={onSettled}
        />
      </Standing>
    </ViewMarker>
  );
}

/**
 * Nearby places at a low zoom: two or three of their photos fanned in a
 * stack, with how many there are. A tap brings them all into view.
 */
export function ClusterMarker({
  lng,
  lat,
  count,
  stack,
  dimmed,
  onPress,
}: {
  lng: number;
  lat: number;
  count: number;
  stack: readonly MarkerPlace[];
  dimmed: boolean;
  onPress: () => void;
}) {
  const t = useTranslations("map");
  const format = useFormatter();
  const shown = stack.slice(0, 3);
  const [settledCount, setSettledCount] = useState(0);
  const onSettled = useCallback(() => setSettledCount((n) => n + 1), []);
  const look = { size: STACK_CARD, ring: 3, outline: 0 };
  const width = STACK_CARD + STACK_STEP * (shown.length - 1);
  return (
    <ViewMarker
      coordinate={{ latitude: lat, longitude: lng }}
      anchor={{ x: 0.5, y: 0.5 }}
      opacity={dimmed ? 0.45 : 1}
      zIndex={9}
      accessibilityLabel={t("placesHere", { count })}
      stopPropagation
      ready={settledCount >= shown.length}
      onPress={onPress}
    >
      <View
        pointerEvents="none"
        collapsable={false}
        style={[
          styles.stack,
          { width: width + PAD * 2 + 14, height: STACK_CARD + PAD * 2 + 22 },
        ]}
      >
        {shown
          .map((place, index) => {
            const photo = hasPhoto(place.photo) ? photoUri(place.photo) : null;
            return (
              <View
                key={place.id}
                style={[
                  styles.stackCard,
                  {
                    left: PAD + index * STACK_STEP,
                    top: PAD + 14 + (shown.length - 1 - index) * 2,
                    transform: [{ rotate: `${(index - 1) * 6}deg` }],
                  },
                ]}
              >
                <ThumbFrame
                  photo={photo}
                  tone={pinTone(place.color)}
                  color={place.color}
                  icon={categoryIcon(place.icon)}
                  look={look}
                  missing
                  ringColor={WHITE}
                  onSettled={onSettled}
                />
              </View>
            );
          })
          .reverse()}
        <View style={styles.count}>
          <Text
            allowFontScaling={false}
            style={styles.countText}
            numberOfLines={1}
          >
            {format.number(count)}
          </Text>
        </View>
      </View>
    </ViewMarker>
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
          name={stop.kind === "start" ? "flag" : "goal"}
          size={Math.round(size * 0.5)}
          color={WHITE}
          weight="semibold"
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
  standing: { padding: PAD, alignItems: "center" },
  frame: {
    borderCurve: "continuous",
    shadowColor: "#000000",
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  photo: { flex: 1, overflow: "hidden" },
  tip: { marginTop: -1 },
  stack: { position: "relative" },
  stackCard: { position: "absolute" },
  count: {
    position: "absolute",
    top: 0,
    right: 0,
    minWidth: 28,
    height: 28,
    paddingHorizontal: 7,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: WHITE,
    backgroundColor: PIN_TONES.pine,
    alignItems: "center",
    justifyContent: "center",
  },
  countText: {
    color: WHITE,
    fontSize: 14,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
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

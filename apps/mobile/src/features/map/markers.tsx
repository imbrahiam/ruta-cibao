import { Image } from "expo-image";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Polyline } from "react-native-maps";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Polygon } from "react-native-svg";
import { useFormatter, useTranslations } from "use-intl";
import { PhotoFallback, photoUri } from "@/ui/cover-photo";
import { categoryIcon, Icon, type IconName } from "@/ui/icon";
import { ease, PIN_TONES, pinTone, spring, TOUCH, useTheme } from "@/ui/theme";
import { countDiscSize, STACK_FAN_ZOOM } from "./clusters";
import { lineCoordinates } from "./geometry";
import type { LngLat } from "./trail-path";
import type { TrailStop } from "./trail-stops";
import { SETTLE_MS, ViewMarker } from "./view-marker";

/**
 * Marker bodies for the map. Plain views the native map snapshots
 * (`tracksViewChanges` only while they load or animate), so keep them
 * static once settled. White is fixed in both schemes: on a dark map a dark
 * rim loses the marker.
 */
const WHITE = "#FFFFFF";
/** Room for the shadow, the gap and outline, and the add-photo badge. */
const PAD = 5;
const TIP = { width: 12, height: 7 } as const;
/** A place's photo, and the size it grows to while it is the one in hand. */
const THUMB = 48;
const THUMB_SELECTED = 64;
/** A thumbnail at rest is the selected one scaled down from its tip... */
const REST = THUMB / THUMB_SELECTED;
/** ...and smaller still at province zoom, where the basemap is sparse. */
const REST_COMPACT = 40 / THUMB_SELECTED;
/** Below this zoom, resting thumbnails are compact (and stacks fold to one card). */
export const COMPACT_ZOOM = STACK_FAN_ZOOM;
/**
 * The selected thumbnail: a white gap, then the pine ring outside it, so the
 * pine reads as pine on any tile and white holds on both basemaps.
 */
const GAP = 2;
const OUTLINE = 2.5;
const STACK_CARD = 42;
const STACK_STEP = 9;
/** Below zoom 13 a stack is its front card alone, at this size. */
const STACK_CARD_COMPACT = 36;
/** Room above the fan for the count, and how far each card behind rises. */
const STACK_COUNT_ROOM = 14;
const STACK_RISE = 2;
/**
 * The add-photo badge at rest on a place: a disc filled with the tone, a
 * white glyph and a white rim, a little outside the frame's corner.
 */
const BADGE = 18;
const BADGE_GLYPH = 11;
const BADGE_RIM = 1.5;
const BADGE_OUT = 4;
/** Deselecting shrinks back in this long. */
const SHRINK_MS = 180;
/** Long enough for the selection spring to come to rest in the snapshot. */
const SELECT_SETTLE = spring.snap.duration + SETTLE_MS;
/** New places fade and grow in, the first time only and a few at once. */
const ENTER_MS = 180;
const ENTER_SCALE = 0.8;
const ENTER_AT_ONCE = 8;

/**
 * Every thumbnail is laid out at its selected size (the marker's bounds never
 * change, so Android never clips the grown frame and the ground stays put)
 * and drawn at rest scaled to 48 from its tip.
 */
const FRAME = { size: THUMB_SELECTED, ring: 4 } as const;
const MARKER_HEIGHT = PAD * 2 + THUMB_SELECTED + TIP.height - 1;
const THUMB_MARKER = { width: THUMB_SELECTED + PAD * 2, height: MARKER_HEIGHT };
/** Where a thumbnail touches the ground: its tip. */
const THUMB_GROUND = { x: THUMB_MARKER.width / 2, y: MARKER_HEIGHT - PAD };
/** From the tip up to the selected thumbnail's centre. */
export const THUMB_STANDING = THUMB_GROUND.y - (PAD + THUMB_SELECTED / 2);
/**
 * A stack's frame is fixed at its largest form (three fanned cards and the
 * count above them); every form is drawn around the front card's centre,
 * which is where the stack touches the ground.
 */
const STACK_MARKER = {
  width: STACK_CARD + STACK_STEP * 2 + PAD * 2 + STACK_COUNT_ROOM,
  height: STACK_CARD + PAD * 2 + STACK_COUNT_ROOM + STACK_RISE * 4,
};
const STACK_FRONT_TOP = PAD + STACK_COUNT_ROOM + STACK_RISE * 2;
const STACK_GROUND = {
  x: PAD + STACK_CARD / 2,
  y: STACK_FRONT_TOP + STACK_CARD / 2,
};
/** The selected place's coordinate, drawn in development to check the ground. */
const DEBUG_CROSS = { width: 9, height: 9 };

/** Whether a stored photo path is worth trying at all. */
export function hasPhoto(url: string | null | undefined): url is string {
  return Boolean(url && /^(\/|https?:\/\/)/.test(url));
}

const seen = new Set<string>();
let entering = 0;

/** Whether a marker appearing now gets an entrance: first time, eight at once. */
function claimEntrance(id: string, reduced: boolean): boolean {
  if (seen.has(id)) return false;
  seen.add(id);
  if (reduced || entering >= ENTER_AT_ONCE) return false;
  entering += 1;
  setTimeout(() => {
    entering -= 1;
  }, ENTER_MS);
  return true;
}

/**
 * A photo in a rounded square, edge to edge, framed by a thick ring in its
 * tone. Without a photo, or when it fails, the frame is filled with the tone
 * and the category glyph in white (an intentional category tile) and, for a
 * place that has no photo yet, the add-photo badge just outside its corner.
 */
function ThumbFrame({
  photo,
  tone,
  color,
  icon,
  size,
  ring,
  missing,
  badge = BADGE,
  badgeLow = false,
  ringColor,
  onSettled,
}: {
  photo: string | null;
  tone: string;
  color: string;
  icon: IconName;
  size: number;
  ring: number;
  missing: boolean;
  badge?: number;
  /** The badge at the lower corner, when a count holds the upper one. */
  badgeLow?: boolean;
  ringColor?: string;
  onSettled?: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const shown = photo && !failed ? photo : null;
  const corner = Math.round(size * 0.3);
  useEffect(() => {
    if (!shown) onSettled?.();
  }, [shown, onSettled]);
  return (
    <View
      style={[
        styles.frame,
        {
          width: size,
          height: size,
          borderRadius: corner,
          padding: ring,
          backgroundColor: ringColor ?? tone,
        },
      ]}
    >
      <View
        style={[styles.photo, { borderRadius: Math.max(corner - ring, 2) }]}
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
            variant="solid"
            glyph={Math.round(size * 0.46)}
          />
        )}
      </View>
      {missing && !shown ? (
        <View
          style={[
            styles.badge,
            {
              ...(badgeLow ? { bottom: -BADGE_OUT } : { top: -BADGE_OUT }),
              right: -BADGE_OUT,
              width: badge,
              height: badge,
              borderRadius: badge / 2,
              borderWidth: (BADGE_RIM * badge) / BADGE,
              backgroundColor: tone,
            },
          ]}
        >
          <Icon
            name="imagePlus"
            size={Math.round((BADGE_GLYPH * badge) / BADGE)}
            color={WHITE}
            weight="semibold"
          />
        </View>
      ) : null}
    </View>
  );
}

/**
 * A frame standing on a short pointer, so the spot is exact. One value
 * scales it from the pointer's tip both ways: selecting springs it from 48
 * (40 when `compact`) to 64, deselecting shrinks it back in 180 ms. Reduced
 * motion: the size changes without motion.
 */
function Standing({
  selected,
  compact = false,
  enters = false,
  tone,
  outline,
  children,
}: {
  selected: boolean;
  compact?: boolean;
  enters?: boolean;
  tone: string;
  outline: string;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const rest = restScale(compact);
  const scale = useSharedValue(rest);
  const entrance = useSharedValue(enters ? 0 : 1);
  useEffect(() => {
    if (reduced) scale.set(selected ? 1 : rest);
    else if (selected) scale.set(withSpring(1, spring.snap));
    else scale.set(withTiming(rest, { duration: SHRINK_MS, easing: ease.out }));
  }, [selected, rest, reduced, scale]);
  useEffect(() => {
    if (enters)
      entrance.set(withTiming(1, { duration: ENTER_MS, easing: ease.out }));
  }, [enters, entrance]);
  const animated = useAnimatedStyle(() => {
    const enter = entrance.get();
    return {
      opacity: enter,
      transform: [
        { scale: scale.get() * (ENTER_SCALE + (1 - ENTER_SCALE) * enter) },
      ],
    };
  });
  return (
    <View pointerEvents="none" collapsable={false} style={styles.standing}>
      <Animated.View collapsable={false} style={[styles.grows, animated]}>
        <View>
          {selected ? (
            <View
              style={[
                styles.outline,
                {
                  borderRadius:
                    Math.round(THUMB_SELECTED * 0.3) + GAP + OUTLINE,
                  borderColor: outline,
                },
              ]}
            />
          ) : null}
          {children}
        </View>
        <Svg width={TIP.width} height={TIP.height} style={styles.tip}>
          <Polygon
            points={`0,0 ${TIP.width},0 ${TIP.width / 2},${TIP.height}`}
            fill={selected ? outline : tone}
          />
        </Svg>
      </Animated.View>
    </View>
  );
}

function restScale(compact: boolean) {
  return compact ? REST_COMPACT : REST;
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
  compact,
  dimmed,
  onPress,
}: {
  place: MarkerPlace;
  selected: boolean;
  /** Province zoom: the resting thumbnail is 40. */
  compact: boolean;
  dimmed: boolean;
  onPress: () => void;
}) {
  const t = useTranslations("map");
  const reduced = useReducedMotion();
  const { colors } = useTheme();
  const [enters] = useState(() => claimEntrance(place.id, reduced));
  const [settled, setSettled] = useState(false);
  const onSettled = useCallback(() => setSettled(true), []);
  const tone = pinTone(place.color);
  const photo = hasPhoto(place.photo) ? photoUri(place.photo) : null;
  return (
    <ViewMarker
      coordinate={{ latitude: place.lat, longitude: place.lng }}
      size={THUMB_MARKER}
      ground={THUMB_GROUND}
      dimmed={dimmed && !selected}
      changes={`${selected}-${compact}`}
      zIndex={selected ? 15 : 8}
      accessibilityLabel={photo ? place.name : `${place.name}. ${t("noPhoto")}`}
      stopPropagation
      ready={settled}
      settle={SELECT_SETTLE}
      onPress={onPress}
    >
      <Standing
        selected={selected}
        compact={compact}
        enters={enters}
        tone={tone}
        outline={colors.accentInk}
      >
        <ThumbFrame
          photo={photo}
          tone={tone}
          color={place.color}
          icon={categoryIcon(place.icon)}
          size={FRAME.size}
          ring={FRAME.ring}
          missing
          badge={BADGE / restScale(compact)}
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
  compact,
  dimmed,
  above = false,
  onPress,
}: {
  name: string;
  lng: number;
  lat: number;
  photo: string | null | undefined;
  compact: boolean;
  dimmed: boolean;
  /** Rutas: the starts stand above every stack and place. */
  above?: boolean;
  onPress: () => void;
}) {
  const [settled, setSettled] = useState(false);
  const onSettled = useCallback(() => setSettled(true), []);
  const uri = hasPhoto(photo) ? photoUri(photo) : null;
  return (
    <ViewMarker
      coordinate={{ latitude: lat, longitude: lng }}
      size={THUMB_MARKER}
      ground={THUMB_GROUND}
      dimmed={dimmed}
      changes={compact}
      zIndex={above ? 16 : 7}
      accessibilityLabel={name}
      stopPropagation
      ready={settled}
      onPress={onPress}
    >
      <Standing
        selected={false}
        compact={compact}
        tone={PIN_TONES.trail}
        outline={PIN_TONES.trail}
      >
        <ThumbFrame
          photo={uri}
          tone={PIN_TONES.trail}
          color={PIN_TONES.trail}
          icon="trail"
          size={FRAME.size}
          ring={FRAME.ring}
          missing={false}
          onSettled={onSettled}
        />
      </Standing>
    </ViewMarker>
  );
}

/**
 * Nearby places at a low zoom. From zoom 13 in, two or three of their photos
 * fanned with how many there are; from 11 to 13, the front photo alone at 36
 * with the count; below 11, the count alone on a pine disc that grows with
 * it. A tap brings them all into view. The add-photo badge appears once, on
 * the front card, only when it has no photo (photos sort to the front). The
 * form is part of the marker's key: a new form is a new snapshot.
 */
export function ClusterMarker({
  lng,
  lat,
  count,
  stack,
  form,
  dimmed,
  onPress,
}: {
  lng: number;
  lat: number;
  count: number;
  stack: readonly MarkerPlace[];
  form: "fan" | "card" | "count";
  dimmed: boolean;
  onPress: () => void;
}) {
  const t = useTranslations("map");
  const format = useFormatter();
  const { colors } = useTheme();
  const shown =
    form === "fan"
      ? stack.slice(0, 3)
      : form === "card"
        ? stack.slice(0, 1)
        : [];
  const [settledCount, setSettledCount] = useState(0);
  const onSettled = useCallback(() => setSettledCount((n) => n + 1), []);
  const card = form === "fan" ? STACK_CARD : STACK_CARD_COMPACT;
  const disc = countDiscSize(count);
  return (
    <ViewMarker
      coordinate={{ latitude: lat, longitude: lng }}
      size={STACK_MARKER}
      ground={STACK_GROUND}
      dimmed={dimmed}
      zIndex={9}
      accessibilityLabel={t("placesHere", { count })}
      stopPropagation
      ready={settledCount >= shown.length}
      onPress={onPress}
    >
      <View pointerEvents="none" collapsable={false} style={styles.stack}>
        {shown
          .map((place, index) => {
            const photo = hasPhoto(place.photo) ? photoUri(place.photo) : null;
            return (
              <View
                key={place.id}
                style={[
                  styles.stackCard,
                  form === "fan"
                    ? {
                        left: PAD + index * STACK_STEP,
                        top: STACK_FRONT_TOP - index * STACK_RISE,
                        transform: [{ rotate: `${(index - 1) * 6}deg` }],
                      }
                    : {
                        left: STACK_GROUND.x - card / 2,
                        top: STACK_GROUND.y - card / 2,
                      },
                ]}
              >
                <ThumbFrame
                  photo={photo}
                  tone={pinTone(place.color)}
                  color={place.color}
                  icon={categoryIcon(place.icon)}
                  size={card}
                  ring={3}
                  missing={index === 0}
                  badgeLow={form === "card"}
                  ringColor={WHITE}
                  onSettled={onSettled}
                />
              </View>
            );
          })
          .reverse()}
        {form === "count" ? (
          <View
            style={[
              styles.countDisc,
              {
                left: STACK_GROUND.x - disc / 2,
                top: STACK_GROUND.y - disc / 2,
                width: disc,
                height: disc,
                borderRadius: disc / 2,
              },
            ]}
          >
            <Text
              allowFontScaling={false}
              style={[styles.countDiscText, { color: colors.onAccent }]}
              numberOfLines={1}
            >
              {format.number(count)}
            </Text>
          </View>
        ) : (
          <View
            style={[
              styles.count,
              form === "card"
                ? {
                    left: STACK_GROUND.x + card / 2 - 10,
                    top: STACK_GROUND.y - card / 2 - STACK_COUNT_ROOM,
                  }
                : { top: 0, right: 0 },
            ]}
          >
            <Text
              allowFontScaling={false}
              style={styles.countText}
              numberOfLines={1}
            >
              {format.number(count)}
            </Text>
          </View>
        )}
      </View>
    </ViewMarker>
  );
}

/**
 * Development only (`MAP_DEBUG`): a 9 pt cross centred on a coordinate, to
 * check that a marker's tip touches the place it stands for.
 */
export function GroundCross({ lng, lat }: { lng: number; lat: number }) {
  const { colors } = useTheme();
  return (
    <ViewMarker
      coordinate={{ latitude: lat, longitude: lng }}
      size={DEBUG_CROSS}
      tappable={false}
      zIndex={99}
    >
      <View style={[styles.crossAcross, { backgroundColor: colors.danger }]} />
      <View style={[styles.crossUpright, { backgroundColor: colors.danger }]} />
    </ViewMarker>
  );
}

const STOP_DISC = 26;
/** A stop's tap target, centred on its point. */
const STOP_TARGET = { width: TOUCH, height: TOUCH };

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
            size={STOP_TARGET}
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
  grows: { alignItems: "center", transformOrigin: "50% 100%" },
  outline: {
    position: "absolute",
    top: -(GAP + OUTLINE),
    right: -(GAP + OUTLINE),
    bottom: -(GAP + OUTLINE),
    left: -(GAP + OUTLINE),
    borderWidth: OUTLINE,
    backgroundColor: WHITE,
    borderCurve: "continuous",
  },
  badge: {
    position: "absolute",
    borderColor: WHITE,
    alignItems: "center",
    justifyContent: "center",
  },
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
  stack: { flex: 1 },
  stackCard: { position: "absolute" },
  countDisc: {
    position: "absolute",
    borderWidth: 2,
    borderColor: WHITE,
    backgroundColor: PIN_TONES.pine,
    alignItems: "center",
    justifyContent: "center",
  },
  countDiscText: {
    fontSize: 17,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  crossAcross: {
    position: "absolute",
    left: 0,
    right: 0,
    top: (DEBUG_CROSS.height - 1) / 2,
    height: 1,
  },
  crossUpright: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: (DEBUG_CROSS.width - 1) / 2,
    width: 1,
  },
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

import {
  type MunicipalBoundaries,
  type MunicipalFeature,
  municipalityAt,
} from "@ruta/shared/boundaries";
import { PROVINCE_BOUNDS } from "@ruta/shared/geo";
import * as Location from "expo-location";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import MapView, { type LatLng, Polygon } from "react-native-maps";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Rect } from "react-native-svg";
import { useFormatter, useTranslations } from "use-intl";
import { basemapProps, usesGoogleMaps } from "@/features/map/basemap";
import { afterMove, MAP_DEBUG, moveCamera } from "@/features/map/camera";
import { SABANETA, useBoundaries } from "@/features/map/data";
import {
  type MapPoint,
  project,
  regionAt,
  zoomForRegion,
} from "@/features/map/geometry";
import { setPickedLocation } from "@/features/map/picked-location";
import { metres } from "@/features/map/trail-path";
import {
  lastKnownProvincePoint,
  useLocationPermission,
} from "@/features/map/use-location-permission";
import { ActionBar, PillButton } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { haptic } from "@/ui/pressable";
import { IconButton, NavButton } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import {
  floating,
  palettes,
  radius,
  space,
  spring,
  useTheme,
  withAlpha,
} from "@/ui/theme";
import { useToast } from "@/ui/toast";

/** The pin's box: a 32 head on a needle whose tip is the box's bottom edge. */
const PIN_WIDTH = 40;
const PIN_HEIGHT = 52;
/** A programmatic move farther than this many screens is a cut, not a glide. */
const FAR_SCREENS = 1.5;
/** Development check: the camera centre must be this close to the needle tip. */
const TIP_SLACK = 2;

type Where =
  | { state: "loading" }
  | { state: "outside" }
  | { state: "inside"; municipality: { id: string; name: string } | null };

/** Inside the province's rectangle: the last resort with no polygons at all. */
function inProvinceBounds([lng, lat]: [number, number]): boolean {
  const [west, south, east, north] = PROVINCE_BOUNDS;
  return west <= lng && lng <= east && south <= lat && lat <= north;
}

type Outline = { coordinates: LatLng[]; holes: LatLng[][] };

const latLng = ([longitude, latitude]: number[]): LatLng => ({
  latitude: latitude ?? 0,
  longitude: longitude ?? 0,
});

/**
 * The province to draw: its union when the API sends one (only the real
 * outer edge), otherwise each town's polygons.
 */
function provinceOutline(
  boundaries: MunicipalBoundaries | undefined,
): Outline[] {
  if (!boundaries) return [];
  const shapes: MunicipalFeature["geometry"][] = boundaries.province
    ? [boundaries.province]
    : boundaries.features.map((feature) => feature.geometry);
  return shapes.flatMap((shape) =>
    (shape.type === "MultiPolygon" ? shape.coordinates : [shape.coordinates])
      .filter((rings) => rings[0])
      .map(([outer = [], ...holes]) => ({
        coordinates: outer.map(latLng),
        holes: holes.map((ring) => ring.map(latLng)),
      })),
  );
}

/** Metres from `point` to the outline's nearest vertex, or null with none. */
function metresToProvince(point: MapPoint, outline: Outline[]): number | null {
  let nearest: number | null = null;
  for (const { coordinates } of outline)
    for (const { latitude, longitude } of coordinates) {
      const away = metres(point, { lng: longitude, lat: latitude });
      if (nearest === null || away < nearest) nearest = away;
    }
  return nearest;
}

/**
 * Where the pin is: the town from the polygons (the API's, or the saved
 * offline copy when there is no signal), or only inside or outside the
 * province's rectangle when neither exists. While the API's polygons are on
 * their way the answer is "loading", never a guess that could be sent.
 */
function whereIs(
  center: [number, number],
  boundaries: ReturnType<typeof useBoundaries>,
): Where {
  if (boundaries.isPending) return { state: "loading" };
  const found = municipalityAt(
    { lng: center[0], lat: center[1] },
    boundaries.data,
  );
  if (found.state === "inside")
    return { state: "inside", municipality: found.municipality };
  if (found.state === "outside") return { state: "outside" };
  return inProvinceBounds(center)
    ? { state: "inside", municipality: null }
    : { state: "outside" };
}

export default function PickLocationScreen() {
  const params = useLocalSearchParams<{ lng?: string; lat?: string }>();
  const t = useTranslations("picker");
  const tc = useTranslations("common");
  const tm = useTranslations("map");
  const td = useTranslations("directions");
  const format = useFormatter();
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const map = useRef<MapView>(null);
  const { width, height } = useWindowDimensions();
  const boundaries = useBoundaries();
  const lng = params.lng ? Number(params.lng) : NaN;
  const lat = params.lat ? Number(params.lat) : NaN;
  const hasInitial = Number.isFinite(lng) && Number.isFinite(lat);
  const [center, setCenter] = useState<[number, number]>(
    hasInitial ? [lng, lat] : [SABANETA.lng, SABANETA.lat],
  );
  const moved = useRef(false);
  const [ready, setReady] = useState(false);
  const dragging = useRef(false);
  const reduced = useReducedMotion();
  const lift = useSharedValue(0);
  const [summaryHeight, setSummaryHeight] = useState(100);
  const actionHeight = 52 + Math.max(insets.bottom, space.md);
  const cardHeight = summaryHeight + actionHeight;
  /*
   * The crosshair's box and the camera's centre must agree. MapKit adds the
   * safe area to its margins, Google does not: on MapKit the box starts under
   * the status bar and the bottom margin leaves out the home inset it adds.
   */
  const google = usesGoogleMaps();
  const boxTop = google ? 0 : insets.top;
  const mapPadding = {
    top: 0,
    left: 0,
    right: 0,
    bottom: google ? cardHeight : Math.max(cardHeight - insets.bottom, 0),
  };
  const needle = { x: width / 2, y: (boxTop + height - cardHeight) / 2 };
  const zoom = useRef(hasInitial ? 16.5 : 14);
  /** Publishes the camera's centre if MapKit swallows a move's region event. */
  const sync = useRef<ReturnType<typeof afterMove> | null>(null);
  /** Bumped by every move and pan: a move measured after a newer one is dropped. */
  const moveId = useRef(0);
  useEffect(() => () => sync.current?.cancel(), []);

  const where = whereIs(center, boundaries);
  const outside = where.state === "outside";
  const outline = useMemo(
    () => provinceOutline(boundaries.data),
    [boundaries.data],
  );
  const away = outside
    ? metresToProvince({ lng: center[0], lat: center[1] }, outline)
    : null;
  // Outside the province the pin greys out and wears a slash.
  const pinColor = outside ? colors.textSecondary : palettes[scheme].pin;
  const pinStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -lift.get() * 10 },
      { scale: 1 + lift.get() * 0.06 },
    ],
  }));
  const shadowStyle = useAnimatedStyle(() => ({
    opacity: 0.25 - lift.get() * 0.12,
    transform: [{ scale: 1 - lift.get() * 0.3 }],
  }));

  /**
   * The point under the needle is the camera's centre: read it from the map.
   * In development, say when the two drift apart.
   */
  const readCenter = async () => {
    const view = map.current;
    const camera = await view?.getCamera().catch(() => null);
    if (!view || !camera) return;
    setCenter([camera.center.longitude, camera.center.latitude]);
    if (!MAP_DEBUG) return;
    const drawn = await view
      .pointForCoordinate(camera.center)
      .catch(() => null);
    const off = drawn ? Math.hypot(drawn.x - needle.x, drawn.y - needle.y) : 0;
    if (off > TIP_SLACK)
      console.warn("PickLocation: the camera centre is off the needle", {
        drawn,
        needle,
        off,
      });
  };

  /**
   * A programmatic move. The card follows the target at once; the real
   * centre is published when the map reports the move, or once the camera
   * has stopped if MapKit swallows the event. A far move is a cut, which
   * always reports. A newer move or a pan drops it if it is still measuring.
   */
  const moveTo = (focus: MapPoint, to: number, cut = false) => {
    const view = map.current;
    if (!view) return;
    const id = ++moveId.current;
    const from = project({ lng: center[0], lat: center[1] });
    const there = project(focus);
    const far =
      Math.hypot(there.x - from.x, there.y - from.y) * 2 ** zoom.current >
      FAR_SCREENS * Math.max(width, height);
    setCenter([focus.lng, focus.lat]);
    sync.current?.cancel();
    sync.current = afterMove(view, () => void readCenter());
    void moveCamera(view, {
      focus,
      zoom: to,
      target: needle,
      animated: !(cut || far || reduced),
      current: () => id === moveId.current,
    });
  };

  const location = useLocationPermission();
  // Once, when the map is ready: a later layout must not move it again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: moveTo reads the latest layout
  useEffect(() => {
    if (!ready || !location.granted || hasInitial || moved.current) return;
    let active = true;
    void lastKnownProvincePoint()
      .then((point) => {
        if (active && !moved.current && point) moveTo(point, 15, true);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [ready, location.granted, hasInitial]);
  const pan = () => {
    moved.current = true;
    moveId.current += 1;
    if (dragging.current) return;
    dragging.current = true;
    if (!reduced) lift.set(withSpring(1, spring.snap));
  };

  /** Back over the capital, so the pin lands inside the province. */
  const backToProvince = () => {
    moved.current = true;
    moveTo(SABANETA, 14);
  };

  const locate = async () => {
    moved.current = true;
    try {
      if (!(await location.request())) {
        toast.show({ title: t("locationDenied"), tone: "info" });
        return;
      }
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      moveTo(
        { lng: position.coords.longitude, lat: position.coords.latitude },
        16.5,
      );
    } catch {
      toast.show({
        title: tm("locationFailed"),
        body: t("locationFailedBody"),
        tone: "error",
      });
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        {...basemapProps(scheme)}
        initialRegion={regionAt(center, hasInitial ? 16.5 : 14, width, height)}
        mapPadding={mapPadding}
        showsUserLocation={location.granted}
        showsMyLocationButton={false}
        showsCompass={false}
        showsBuildings={false}
        showsIndoors={false}
        toolbarEnabled={false}
        pitchEnabled={false}
        rotateEnabled={false}
        onMapReady={() => {
          // The initial region centres the whole view: put its point under
          // the needle, which sits in the padded area.
          moveTo({ lng: center[0], lat: center[1] }, zoom.current, true);
          setReady(true);
        }}
        onPanDrag={pan}
        onTouchMove={usesGoogleMaps() ? undefined : pan}
        onRegionChangeStart={(_region, details) => {
          if (details?.isGesture) pan();
        }}
        onRegionChangeComplete={(region) => {
          sync.current?.arrived();
          zoom.current = zoomForRegion(region, width);
          if (dragging.current) void haptic("light");
          dragging.current = false;
          if (!reduced) lift.set(withSpring(0, spring.snap));
          // The camera target is the centre of the padded area, which is
          // where the crosshair sits; the region's centre is the whole view's.
          void readCenter();
        }}
      >
        {/* The province, always: outside, it shows which way to go. */}
        {outline.map((shape, index) => (
          <Polygon
            // biome-ignore lint/suspicious/noArrayIndexKey: the outline is fixed per load
            key={index}
            coordinates={shape.coordinates}
            holes={shape.holes}
            strokeColor={palettes[scheme].pin}
            strokeWidth={2}
            fillColor={withAlpha(palettes[scheme].pin, 0.06)}
          />
        ))}
      </MapView>

      <View
        pointerEvents="none"
        style={[styles.crosshair, { top: boxTop, bottom: cardHeight }]}
      >
        <Animated.View style={[styles.groundShadow, shadowStyle]} />
        <Animated.View style={[styles.pin, pinStyle]}>
          {/* The needle's tip, not the head, is the point: the blue "you"
              dot stays readable beside it. */}
          <Svg width={PIN_WIDTH} height={PIN_HEIGHT}>
            <Rect
              x={PIN_WIDTH / 2 - 1.5}
              y={30}
              width={3}
              height={PIN_HEIGHT - 30}
              rx={1.5}
              fill={pinColor}
            />
            <Circle
              cx={PIN_WIDTH / 2}
              cy={17}
              r={15}
              fill={pinColor}
              stroke={palettes[scheme].background}
              strokeWidth={3}
            />
          </Svg>
          <View
            style={[styles.pinDot, { backgroundColor: palettes[scheme].onPin }]}
          />
          {outside ? (
            <View
              style={[
                styles.outsideBadge,
                floating(scheme),
                { backgroundColor: colors.background },
              ]}
            >
              <Icon
                name="pinOff"
                size={12}
                color="textSecondary"
                weight="semibold"
              />
            </View>
          ) : null}
        </Animated.View>
      </View>

      <View
        style={[
          styles.top,
          {
            top: insets.top + space.sm,
            left: insets.left + space.md,
            right: insets.right + space.md,
          },
        ]}
      >
        <NavButton
          icon="chevronLeft"
          label={tc("back")}
          onPress={() => router.back()}
        />
        <IconButton
          icon="locateFixed"
          label={t("locate")}
          variant="glass"
          onPress={locate}
        />
      </View>

      <View
        onLayout={(event) =>
          setSummaryHeight(Math.round(event.nativeEvent.layout.height))
        }
        style={[
          styles.card,
          floating(scheme),
          {
            backgroundColor: colors.page,
            bottom: actionHeight,
            paddingLeft: insets.left + space.gutter,
            paddingRight: insets.right + space.gutter,
          },
        ]}
      >
        <Text
          variant="sheetTitle"
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
        >
          {where.state === "inside"
            ? (where.municipality?.name ?? t("province"))
            : where.state === "outside"
              ? t("outsideTitle")
              : t("loadingBounds")}
        </Text>
        <Text variant="body" tone="secondary">
          {where.state === "outside" ? t("outsideMove") : t("hint")}
        </Text>
        {away !== null ? (
          <View style={styles.away}>
            <Icon name="distance" size={18} color="textSecondary" />
            <Text variant="body" tone="secondary" style={styles.awayText}>
              {t("distance", {
                distance: td("distanceKilometers", {
                  distance: format.number(away / 1000, {
                    maximumFractionDigits: away < 10_000 ? 1 : 0,
                  }),
                }),
              })}
            </Text>
          </View>
        ) : null}
      </View>
      <ActionBar>
        {where.state === "outside" ? (
          <PillButton
            label={t("backToProvince")}
            icon="map"
            onPress={backToProvince}
            testID="pick-back-to-province"
          />
        ) : (
          <PillButton
            label={t("confirm")}
            icon="pin"
            disabled={where.state === "loading"}
            testID="pick-confirm"
            onPress={() => {
              if (where.state !== "inside") return;
              haptic("success");
              setPickedLocation({
                lng: center[0],
                lat: center[1],
                municipalityId: where.municipality?.id ?? null,
                municipalityName: where.municipality?.name ?? null,
                source: "picked",
              });
              router.back();
            }}
          />
        )}
      </ActionBar>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: {
    position: "absolute",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  crosshair: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  /** As much room under the pin as it is tall: the needle's tip is the centre. */
  pin: { marginBottom: PIN_HEIGHT, alignItems: "center" },
  pinDot: {
    position: "absolute",
    top: 11,
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  outsideBadge: {
    position: "absolute",
    top: -3,
    right: -1,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  groundShadow: {
    position: "absolute",
    width: 14,
    height: 5,
    borderRadius: 3,
    backgroundColor: "#000",
  },
  away: { flexDirection: "row", alignItems: "center", gap: space.sm },
  awayText: { flex: 1 },
  card: {
    position: "absolute",
    left: 0,
    right: 0,
    paddingTop: space.gutter,
    paddingBottom: space.lg,
    gap: space.sm,
    borderTopLeftRadius: radius.panel,
    borderTopRightRadius: radius.panel,
  },
});

import { municipalityAt } from "@ruta/shared/boundaries";
import * as Location from "expo-location";
import { router, useLocalSearchParams } from "expo-router";
import { ChevronLeft, LocateFixed, MapPin } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import MapView from "react-native-maps";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { useTranslations } from "use-intl";
import { basemapProps, usesGoogleMaps } from "@/features/map/basemap";
import { SABANETA, useBoundaries } from "@/features/map/data";
import { regionAt } from "@/features/map/geometry";
import { setPickedLocation } from "@/features/map/picked-location";
import {
  lastKnownProvincePoint,
  useLocationPermission,
} from "@/features/map/use-location-permission";
import { ActionBar, PillButton } from "@/ui/button";
import { haptic } from "@/ui/pressable";
import { IconButton } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { floating, palettes, radius, space, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";

export default function PickLocationScreen() {
  const params = useLocalSearchParams<{ lng?: string; lat?: string }>();
  const t = useTranslations("picker");
  const tc = useTranslations("common");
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

  const where = municipalityAt(
    { lng: center[0], lat: center[1] },
    boundaries.data,
  );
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

  const location = useLocationPermission();
  useEffect(() => {
    if (!ready || !location.granted || hasInitial || moved.current) return;
    let active = true;
    void lastKnownProvincePoint()
      .then((point) => {
        if (active && !moved.current && point) {
          map.current?.animateToRegion(
            regionAt([point.lng, point.lat], 15, width, height),
            0,
          );
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [ready, location.granted, hasInitial, width, height]);
  const pan = () => {
    moved.current = true;
    if (dragging.current) return;
    dragging.current = true;
    if (!reduced) lift.set(withSpring(1, { duration: 200, dampingRatio: 1 }));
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
      map.current?.animateToRegion(
        regionAt(
          [position.coords.longitude, position.coords.latitude],
          16.5,
          width,
          height,
        ),
        reduced ? 0 : 600,
      );
    } catch {
      toast.show({
        title: tc("errorTitle"),
        body: tc("errorBody"),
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
        mapPadding={{ top: 0, bottom: cardHeight, left: 0, right: 0 }}
        showsUserLocation={location.granted}
        showsMyLocationButton={false}
        showsCompass={false}
        showsBuildings={false}
        showsIndoors={false}
        toolbarEnabled={false}
        pitchEnabled={false}
        rotateEnabled={false}
        loadingEnabled
        onMapReady={() => setReady(true)}
        loadingBackgroundColor={colors.page}
        onPanDrag={pan}
        onTouchMove={usesGoogleMaps() ? undefined : pan}
        onRegionChangeStart={(_region, details) => {
          if (details?.isGesture) pan();
        }}
        onRegionChangeComplete={async () => {
          if (dragging.current) void haptic("light");
          dragging.current = false;
          if (!reduced)
            lift.set(withSpring(0, { duration: 350, dampingRatio: 0.6 }));
          // The camera target is the centre of the padded area, which is
          // where the crosshair sits; the region's centre is the whole view's.
          const camera = await map.current?.getCamera();
          if (camera)
            setCenter([camera.center.longitude, camera.center.latitude]);
        }}
      />

      <View
        pointerEvents="none"
        style={[styles.crosshair, { bottom: cardHeight }]}
      >
        <Animated.View style={[styles.groundShadow, shadowStyle]} />
        <Animated.View style={[styles.pin, pinStyle]}>
          <Svg width={40} height={52} viewBox="0 0 48 60">
            <Path
              d="M24 58 C24 58 4 37.5 4 24 A20 20 0 1 1 44 24 C44 37.5 24 58 24 58 Z"
              fill={palettes[scheme].pin}
              stroke={palettes[scheme].background}
              strokeWidth={3}
            />
          </Svg>
          <View
            style={[styles.pinDot, { backgroundColor: palettes[scheme].onPin }]}
          />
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
        <IconButton
          icon={ChevronLeft}
          label={tc("back")}
          variant="glass"
          onPress={() => router.back()}
          haptic="none"
        />
        <IconButton
          icon={LocateFixed}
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
            ? where.municipality.name
            : where.state === "outside"
              ? t("outside")
              : t("moveHint")}
        </Text>
        <Text variant="body" tone="secondary">
          {where.state === "outside" ? t("outsideBody") : t("hint")}
        </Text>
      </View>
      <ActionBar>
        <PillButton
          label={t("confirm")}
          icon={MapPin}
          disabled={where.state === "outside"}
          testID="pick-confirm"
          onPress={() => {
            haptic("success");
            setPickedLocation({
              lng: center[0],
              lat: center[1],
              municipalityId:
                where.state === "inside" ? where.municipality.id : null,
              municipalityName:
                where.state === "inside" ? where.municipality.name : null,
            });
            router.back();
          }}
        />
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
    top: 0,
    left: 0,
    right: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  pin: { marginBottom: 52, alignItems: "center" },
  pinDot: {
    position: "absolute",
    top: 12,
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  groundShadow: {
    position: "absolute",
    width: 14,
    height: 5,
    borderRadius: 3,
    backgroundColor: "#000",
  },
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

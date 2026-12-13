import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import MapView from "react-native-maps";
import { useTranslations } from "use-intl";
import { basemapProps, usesGoogleMaps } from "@/features/map/basemap";
import { MAP_DEBUG, moveCamera } from "@/features/map/camera";
import { type MapSize, regionAt } from "@/features/map/geometry";
import {
  type PickedLocation,
  setPickedLocation,
  usePickedLocation,
} from "@/features/map/picked-location";
import { PillButton } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { PressableScale } from "@/ui/pressable";
import { Text } from "@/ui/text";
import { floating, palettes, radius, space, useTheme } from "@/ui/theme";

/** The box of an empty field, as `Field` and `NativePicker`. */
const BOX = 52;
const PREVIEW_HEIGHT = 140;
/** About 700 m across, as the place cards on native. */
const PREVIEW_ZOOM = 15.5;
/**
 * MapKit draws its legal label in the map's bottom corner: the map runs this
 * far past the preview's top and bottom edges, so the label falls outside the
 * crop while the point stays centred.
 */
const LEGAL_CROP = usesGoogleMaps() ? 0 : 32;
/** The point's tile, centred on it: its side and its white rim. */
const PIN_SIZE = 36;
const PIN_RIM = 3;

/**
 * The point a form is about: on open it is the form's saved point (a draft)
 * or empty, then it follows the picker, which hands its answer back through
 * the picked-location store. Until the store is reset it answers with the
 * saved point, so another form's point never shows for a frame.
 */
export function useFormLocation(
  saved: PickedLocation | null = null,
): PickedLocation | null {
  const [start] = useState(saved);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setPickedLocation(start);
    setReady(true);
  }, [start]);
  const picked = usePickedLocation();
  return ready ? picked : start;
}

/**
 * A form's location, drawn as a field: the label above and a bordered box.
 * Empty, the box says "Elegir en el mapa"; once set, it holds a still map of
 * the point and a row under it with the town and a "Cambiar" button, so
 * nothing sits over the map. The whole box opens the picker.
 */
export function LocationField({
  point,
  title,
  required = false,
  error,
}: {
  point: PickedLocation | null;
  title: string;
  required?: boolean;
  error?: string;
}) {
  const t = useTranslations("contribute");
  const tc = useTranslations("common");
  const { colors, scheme } = useTheme();
  const open = () =>
    router.push({
      pathname: "/pick-location",
      params: point ? { lng: String(point.lng), lat: String(point.lat) } : {},
    });
  const where = !point
    ? t("locationPrompt")
    : point.municipalityName
      ? point.source === "gps"
        ? t("locationHere", { town: point.municipalityName })
        : t("place.locationSet", { place: point.municipalityName })
      : t("locationChosen");
  // With a town the row reads as a label and a value, so the town is never
  // the part an ellipsis cuts beside "Cambiar".
  const town = point?.municipalityName;

  return (
    <View style={styles.wrap}>
      <Text variant="label" accessibilityElementsHidden>
        {title}
      </Text>
      <PressableScale
        onPress={open}
        scaleTo={0.99}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${where}`}
        accessibilityHint={required ? undefined : tc("optional")}
        testID="location-field"
        style={[
          styles.box,
          error
            ? { borderColor: colors.danger, borderWidth: 2 }
            : { borderColor: colors.fieldBorder, borderWidth: 1 },
        ]}
      >
        {point ? (
          <View style={styles.preview} pointerEvents="none">
            <PointPreview point={point} />
            <View style={styles.pinSlot}>
              <View
                style={[
                  styles.pin,
                  floating(scheme),
                  {
                    backgroundColor: palettes[scheme].pin,
                    borderColor: palettes[scheme].onPin,
                  },
                ]}
              >
                <Icon name="pin" size={PIN_SIZE / 2} color="onPin" filled />
              </View>
            </View>
          </View>
        ) : null}
        <View style={styles.row}>
          <Icon
            name="pin"
            size={20}
            color={point ? "text" : "textTertiary"}
            weight="semibold"
          />
          {town ? (
            <View style={styles.value}>
              <Text variant="callout" tone="secondary" numberOfLines={1}>
                {point?.source === "gps"
                  ? t("locationHereLabel")
                  : t("locationMarkedLabel")}
              </Text>
              <Text variant="lead" weight="600" numberOfLines={2}>
                {town}
              </Text>
            </View>
          ) : (
            <Text
              variant="lead"
              tone={point ? "primary" : "tertiary"}
              numberOfLines={2}
              style={styles.value}
            >
              {where}
            </Text>
          )}
          {point ? (
            <PillButton
              label={t("change")}
              icon="pencil"
              kind="tonal"
              compact
              fill={false}
              onPress={open}
            />
          ) : (
            <Icon name="chevronRight" size={18} color="textTertiary" />
          )}
        </View>
      </PressableScale>
      {error ? (
        <Text variant="callout" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : required ? null : (
        <Text variant="callout" tone="secondary">
          {tc("optional")}
        </Text>
      )}
    </View>
  );
}

/**
 * The still map of a point, about 700 m across. It mounts once the frame has
 * a size and is keyed on the point, so a new pick is a fresh map; once the
 * map is ready the camera puts the point under the pin's tip. A region set
 * before the view has a size is dropped by MapKit, which then shows the
 * whole country, so nothing here is a controlled region.
 */
function PointPreview({ point }: { point: PickedLocation }) {
  const { scheme } = useTheme();
  const map = useRef<MapView>(null);
  const [size, setSize] = useState<MapSize | null>(null);
  // The tile is centred on the point: the preview's centre, shifted by the crop.
  const tip = (width: number) => ({
    x: width / 2,
    y: PREVIEW_HEIGHT / 2 + LEGAL_CROP,
  });

  return (
    <View
      style={styles.map}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        if (width > 0 && height > 0) setSize({ width, height });
      }}
    >
      {size ? (
        <MapView
          key={`${point.lng},${point.lat}`}
          ref={map}
          style={StyleSheet.absoluteFill}
          {...basemapProps(scheme)}
          initialRegion={regionAt(
            [point.lng, point.lat],
            PREVIEW_ZOOM,
            size.width,
            size.height,
          )}
          liteMode={Platform.OS === "android"}
          scrollEnabled={false}
          zoomEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
          showsCompass={false}
          showsBuildings={false}
          showsIndoors={false}
          toolbarEnabled={false}
          onMapReady={() => {
            const view = map.current;
            if (!view) return;
            void moveCamera(view, {
              focus: point,
              zoom: PREVIEW_ZOOM,
              target: tip(size.width),
              animated: false,
            });
          }}
          onRegionChangeComplete={() => {
            if (!MAP_DEBUG || !map.current) return;
            const target = tip(size.width);
            void map.current
              .pointForCoordinate({ latitude: point.lat, longitude: point.lng })
              .then((drawn) => {
                const off = Math.hypot(drawn.x - target.x, drawn.y - target.y);
                if (off > 4)
                  console.warn("LocationField: the point is off the pin", {
                    drawn,
                    target,
                    off,
                  });
              })
              .catch(() => undefined);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs + 2 },
  box: {
    minHeight: BOX,
    borderRadius: radius.field,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  preview: { height: PREVIEW_HEIGHT, overflow: "hidden" },
  map: {
    position: "absolute",
    left: 0,
    right: 0,
    top: -LEGAL_CROP,
    bottom: -LEGAL_CROP,
  },
  pinSlot: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
  pin: {
    width: PIN_SIZE,
    height: PIN_SIZE,
    borderRadius: PIN_SIZE * 0.3,
    borderCurve: "continuous",
    borderWidth: PIN_RIM,
    alignItems: "center",
    justifyContent: "center",
  },
  row: {
    minHeight: BOX - 2,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.md - 1,
    paddingVertical: space.xs,
  },
  value: { flex: 1 },
});

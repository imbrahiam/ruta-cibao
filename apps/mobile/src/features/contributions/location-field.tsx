import { router } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import MapView from "react-native-maps";
import Svg, { Path } from "react-native-svg";
import { useTranslations } from "use-intl";
import { basemapProps, usesGoogleMaps } from "@/features/map/basemap";
import { regionAt } from "@/features/map/geometry";
import {
  type PickedLocation,
  setPickedLocation,
  usePickedLocation,
} from "@/features/map/picked-location";
import { PillButton } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { PressableScale } from "@/ui/pressable";
import { Text } from "@/ui/text";
import { metrics, palettes, radius, space, useTheme } from "@/ui/theme";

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
  const { width } = useWindowDimensions();
  const open = () =>
    router.push({
      pathname: "/pick-location",
      params: point ? { lng: String(point.lng), lat: String(point.lat) } : {},
    });
  const where = point
    ? point.municipalityName
      ? t("place.locationSet", { place: point.municipalityName })
      : t("locationChosen")
    : t("locationPrompt");
  const frame = Math.min(width, metrics.form) - space.gutter * 2;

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
            <MapView
              style={styles.map}
              {...basemapProps(scheme)}
              region={regionAt(
                [point.lng, point.lat],
                PREVIEW_ZOOM,
                frame,
                PREVIEW_HEIGHT + LEGAL_CROP * 2,
              )}
              scrollEnabled={false}
              zoomEnabled={false}
              rotateEnabled={false}
              pitchEnabled={false}
              showsCompass={false}
              showsBuildings={false}
              showsIndoors={false}
              toolbarEnabled={false}
            />
            <View style={styles.pinSlot}>
              <Svg width={32} height={42} viewBox="0 0 48 60">
                <Path
                  d="M24 58 C24 58 4 37.5 4 24 A20 20 0 1 1 44 24 C44 37.5 24 58 24 58 Z"
                  fill={palettes[scheme].pin}
                  stroke={palettes[scheme].background}
                  strokeWidth={3}
                />
              </Svg>
              <View
                style={[
                  styles.pinDot,
                  { backgroundColor: palettes[scheme].onPin },
                ]}
              />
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
          <Text
            variant="lead"
            tone={point ? "primary" : "tertiary"}
            numberOfLines={1}
            style={styles.value}
          >
            {where}
          </Text>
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
    paddingBottom: 42,
  },
  pinDot: {
    position: "absolute",
    top: PREVIEW_HEIGHT / 2 - 42 + 13,
    width: 8,
    height: 8,
    borderRadius: 4,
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

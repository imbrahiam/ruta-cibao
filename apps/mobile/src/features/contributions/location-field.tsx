import { router } from "expo-router";
import { ChevronRight, MapPin } from "lucide-react-native";
import { useEffect } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import MapView from "react-native-maps";
import Svg, { Path } from "react-native-svg";
import { useTranslations } from "use-intl";
import { basemapProps } from "@/features/map/basemap";
import { regionAt } from "@/features/map/geometry";
import {
  type PickedLocation,
  setPickedLocation,
  usePickedLocation,
} from "@/features/map/picked-location";
import { Icon } from "@/ui/icon";
import { PressableScale } from "@/ui/pressable";
import { Text } from "@/ui/text";
import {
  floating,
  metrics,
  palettes,
  radius,
  raised,
  space,
  useTheme,
} from "@/ui/theme";

const PREVIEW_HEIGHT = 200;
/** About 700 m across, as the place cards on native. */
const PREVIEW_ZOOM = 15.5;

/**
 * The point a form is about: starts empty on every open and fills from the
 * picker, which hands its answer back through the picked-location store.
 */
export function useFormLocation(): PickedLocation | null {
  useEffect(() => setPickedLocation(null), []);
  return usePickedLocation();
}

/**
 * A form's location: a muted map of the point with a "Cambiar" pill once set,
 * a plain row that opens the picker before that.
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
  const t = useTranslations("consultations");
  const tc = useTranslations("common");
  const { colors, scheme } = useTheme();
  const { width } = useWindowDimensions();
  const open = () =>
    router.push({
      pathname: "/pick-location",
      params: point ? { lng: String(point.lng), lat: String(point.lat) } : {},
    });

  if (point) {
    const frame = Math.min(width, metrics.form) - space.gutter * 2;
    return (
      <PressableScale
        onPress={open}
        scaleTo={0.99}
        haptic="light"
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${t("changeLocation")}`}
        testID="location-field"
        style={styles.preview}
      >
        <MapView
          style={StyleSheet.absoluteFill}
          {...basemapProps(scheme)}
          region={regionAt(
            [point.lng, point.lat],
            PREVIEW_ZOOM,
            frame,
            PREVIEW_HEIGHT,
          )}
          scrollEnabled={false}
          zoomEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
          showsCompass={false}
          showsBuildings={false}
          showsIndoors={false}
          toolbarEnabled={false}
          pointerEvents="none"
        />
        <View pointerEvents="none" style={styles.pinSlot}>
          <Svg width={32} height={42} viewBox="0 0 48 60">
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
        </View>
        <View
          style={[
            styles.change,
            floating(scheme),
            { backgroundColor: colors.card },
          ]}
        >
          <Icon as={MapPin} size={16} color="text" />
          <Text variant="label" weight="600">
            {t("changeLocation")}
          </Text>
        </View>
      </PressableScale>
    );
  }

  return (
    <View style={styles.wrap}>
      <PressableScale
        onPress={open}
        scaleTo={0.99}
        haptic="light"
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityHint={required ? undefined : tc("optional")}
        testID="location-field"
        style={[
          styles.row,
          raised(scheme),
          {
            backgroundColor: colors.card,
            borderColor: error ? colors.danger : "transparent",
          },
        ]}
      >
        <View style={[styles.glyph, { backgroundColor: colors.brandSoft }]}>
          <Icon as={MapPin} size={20} color="accentInk" strokeWidth={2.2} />
        </View>
        <Text variant="bodyStrong" style={styles.title}>
          {title}
        </Text>
        {required ? null : (
          <Text variant="label" tone="tertiary">
            {tc("optional")}
          </Text>
        )}
        <Icon as={ChevronRight} size={18} color="textTertiary" />
      </PressableScale>
      {error ? (
        <Text variant="callout" tone="danger">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  preview: {
    height: PREVIEW_HEIGHT,
    borderRadius: radius.card,
    borderCurve: "continuous",
    overflow: "hidden",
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
  change: {
    position: "absolute",
    top: 10,
    left: 10,
    height: 36,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: radius.pill,
  },
  row: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: space.md,
    borderRadius: radius.card,
    borderCurve: "continuous",
    borderWidth: 2,
  },
  glyph: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  title: { flex: 1 },
});

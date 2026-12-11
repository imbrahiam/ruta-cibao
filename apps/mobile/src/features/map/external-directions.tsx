import {
  Host,
  HStack,
  Image,
  Menu,
  Button as NativeButton,
  Text as NativeText,
  VStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  menuIndicator,
  menuStyle,
  minimumScaleFactor,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import * as Clipboard from "expo-clipboard";
import { Linking, Platform, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { PillButton } from "@/ui/button";
import { ICONS } from "@/ui/icon-names";
import { radius, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";

/** Where the person wants to go, and the address to copy when it has one. */
export type Destination = {
  point: { lat: number; lng: number };
  name: string;
  address?: string | null;
};

/** The hand-offs to the phone's own map apps. */
export function useDirections({ point, name, address }: Destination) {
  const t = useTranslations();
  const toast = useToast();
  const coordinates = `${point.lat},${point.lng}`;
  const failed = () =>
    toast.show({
      title: t("common.errorTitle"),
      body: t("directions.handoffFailed"),
      tone: "error",
    });
  const google = () =>
    void Linking.openURL(
      `https://www.google.com/maps/dir/?api=1&destination=${coordinates}`,
    ).catch(failed);
  return {
    apple: () =>
      void Linking.openURL(
        `https://maps.apple.com/?daddr=${coordinates}`,
      ).catch(failed),
    google,
    copy: address
      ? () =>
          void Clipboard.setStringAsync(address).then(
            () => toast.show({ title: t("place.addressCopied"), tone: "info" }),
            () => toast.show({ title: t("common.errorTitle"), tone: "error" }),
          )
      : null,
    /** Android hands the point to whichever map app the person chose. */
    geo: () => {
      const query = encodeURIComponent(`${coordinates}(${name})`);
      void Linking.openURL(`geo:${coordinates}?q=${query}`).catch(google);
    },
  };
}

/** Matches `ActionTile` in `places/place-sections.tsx` and the full `PillButton`. */
const LOOK = {
  tile: { height: 60, radius: radius.option, glyph: 22, text: 14 },
  pill: { height: 52, radius: radius.pill, glyph: 19, text: 17 },
} as const;

/**
 * "Cómo llegar" on iOS: the main action, drawn as a tile or a pill, that opens
 * a system menu anchored to itself (Mapas de Apple, Google Maps, and Copiar
 * dirección when the place has one). Android has no menu: see
 * `ExternalDirectionsButton` and `useDirections().geo`.
 */
export function DirectionsMenu({
  destination,
  label,
  look,
  testID,
}: {
  destination: Destination;
  label: string;
  look: "tile" | "pill";
  testID?: string;
}) {
  const t = useTranslations("place");
  const { colors, scheme } = useTheme();
  const open = useDirections(destination);
  const size = LOOK[look];
  const glyph = (
    <Image
      systemName={ICONS.navigation.ios}
      size={size.glyph}
      color={colors.onPrimary}
    />
  );
  const text = (
    <NativeText
      modifiers={[
        font({ size: size.text, weight: "semibold" }),
        foregroundStyle(colors.onPrimary),
        lineLimit(1),
        // A tile never shrinks its word under 14 pt: its row wraps instead.
        ...(look === "pill" ? [minimumScaleFactor(0.85)] : []),
      ]}
    >
      {label}
    </NativeText>
  );
  const fill = [
    frame({ maxWidth: 10000, maxHeight: 10000 }),
    contentShape(shapes.rectangle()),
  ];
  return (
    <View
      style={[
        look === "tile" ? styles.tile : styles.pill,
        {
          minHeight: size.height,
          borderRadius: size.radius,
          backgroundColor: colors.primary,
        },
      ]}
    >
      <Host colorScheme={scheme} style={StyleSheet.absoluteFill}>
        <Menu
          testID={testID}
          label={
            look === "tile" ? (
              <VStack spacing={4} modifiers={fill}>
                {glyph}
                {text}
              </VStack>
            ) : (
              <HStack spacing={8} modifiers={fill}>
                {glyph}
                {text}
              </HStack>
            )
          }
          modifiers={[
            menuStyle("button"),
            buttonStyle("plain"),
            menuIndicator("hidden"),
            accessibilityLabel(label),
          ]}
        >
          <NativeButton
            label={t("openAppleMaps")}
            systemImage="map"
            onPress={open.apple}
          />
          <NativeButton
            label={t("openGoogleMaps")}
            systemImage="globe"
            onPress={open.google}
          />
          {open.copy ? (
            <NativeButton
              label={t("copyAddress")}
              systemImage="doc.on.doc"
              onPress={open.copy}
            />
          ) : null}
        </Menu>
      </Host>
    </View>
  );
}

/** The full-width "Cómo llegar" pill: a menu on iOS, the `geo:` hand-off on Android. */
export function ExternalDirectionsButton({
  point,
  name,
  label,
}: {
  point: { lat: number; lng: number };
  name: string;
  label: string;
}) {
  const open = useDirections({ point, name });
  if (Platform.OS === "ios") {
    return (
      <DirectionsMenu destination={{ point, name }} label={label} look="pill" />
    );
  }
  return <PillButton label={label} icon="navigation" onPress={open.geo} />;
}

const styles = StyleSheet.create({
  tile: { flex: 1, borderCurve: "continuous", overflow: "hidden" },
  pill: { alignSelf: "stretch", borderCurve: "continuous", overflow: "hidden" },
});

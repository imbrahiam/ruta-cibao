import {
  Host,
  HStack,
  Image,
  Menu,
  Button as NativeButton,
  Text as NativeText,
  Rectangle,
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

/** Matches the full `PillButton`. */
const PILL = { height: 52, glyph: 19, text: 17 } as const;

/**
 * "Cómo llegar" on iOS: the main action, that opens a system menu anchored to
 * itself (Mapas de Apple, Google Maps, and Copiar dirección when the place
 * has one). `pill` draws the full-width button; `overlay` draws nothing and
 * fills its parent as a clear hit area over a tile face drawn in React Native,
 * so every tile in a row shares one type ramp. Android has no menu: see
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
  look: "overlay" | "pill";
  testID?: string;
}) {
  const t = useTranslations("place");
  const { colors, scheme } = useTheme();
  const open = useDirections(destination);
  const fill = [
    frame({ maxWidth: 10000, maxHeight: 10000 }),
    contentShape(shapes.rectangle()),
  ];
  return (
    <View
      style={
        look === "overlay"
          ? StyleSheet.absoluteFill
          : [
              styles.pill,
              { minHeight: PILL.height, backgroundColor: colors.primary },
            ]
      }
    >
      <Host colorScheme={scheme} style={StyleSheet.absoluteFill}>
        <Menu
          testID={testID}
          label={
            look === "overlay" ? (
              <Rectangle modifiers={[foregroundStyle("clear"), ...fill]} />
            ) : (
              <HStack spacing={8} modifiers={fill}>
                <Image
                  systemName={ICONS.navigation.ios}
                  size={PILL.glyph}
                  color={colors.onPrimary}
                />
                <NativeText
                  modifiers={[
                    font({ size: PILL.text, weight: "semibold" }),
                    foregroundStyle(colors.onPrimary),
                    lineLimit(1),
                    minimumScaleFactor(0.85),
                  ]}
                >
                  {label}
                </NativeText>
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
  pill: {
    alignSelf: "stretch",
    borderRadius: radius.pill,
    borderCurve: "continuous",
    overflow: "hidden",
  },
});

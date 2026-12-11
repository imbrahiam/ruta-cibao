import { StyleSheet, View } from "react-native";
import { useCoverPhoto } from "@/ui/cover-photo";
import { categoryIcon, Icon } from "@/ui/icon";
import { badgeColors, pinTone, toward, useTheme, withAlpha } from "@/ui/theme";
import type { DiscoverPlace } from "./data";

/** `hex` moved `black` (0 to 1) of the way toward black. */
function darken(hex: string, black: number): string {
  const value = Number.parseInt(hex.replace(/^#/, ""), 16);
  const fade = (channel: number) => Math.round(channel * (1 - black));
  return `rgb(${fade((value >> 16) & 0xff)}, ${fade((value >> 8) & 0xff)}, ${fade(value & 0xff)})`;
}

export function PlacePicture({
  place,
  framed = false,
}: {
  place: DiscoverPlace;
  framed?: boolean;
}) {
  const { scheme } = useTheme();
  const tone = pinTone(place.categoryColor);
  const look = badgeColors(tone, scheme);
  const photo = useCoverPhoto(place.imageUrl);

  return (
    <View style={StyleSheet.absoluteFill}>
      {framed ? (
        <View
          style={[
            styles.fill,
            styles.center,
            {
              experimental_backgroundImage: `linear-gradient(135deg, ${toward(tone, 0.08)}, ${darken(tone, 0.34)}), radial-gradient(circle closest-side at 50% 34%, rgba(255, 255, 255, 0.22), rgba(255, 255, 255, 0))`,
            },
          ]}
        >
          <View style={styles.glyph}>
            <Icon
              name={categoryIcon(place.categoryIcon)}
              size={40}
              color="rgba(255, 255, 255, 0.9)"
              weight="regular"
            />
          </View>
        </View>
      ) : (
        <View
          style={[
            styles.fill,
            styles.center,
            { backgroundColor: withAlpha(tone, 0.14) },
          ]}
        >
          <Icon
            name={categoryIcon(place.categoryIcon)}
            size={28}
            color={look.ink}
          />
        </View>
      )}
      {photo}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: StyleSheet.absoluteFill,
  center: { alignItems: "center", justifyContent: "center" },
  glyph: { transform: [{ translateY: -26 }] },
});

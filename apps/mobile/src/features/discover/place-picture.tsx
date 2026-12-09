import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { categoryIcon, Icon } from "@/ui/icon";
import { badgeColors, pinTone, toward, useTheme, withAlpha } from "@/ui/theme";
import type { DiscoverPlace } from "./data";

/** `hex` moved `black` (0 to 1) of the way toward black. */
function darken(hex: string, black: number): string {
  const value = Number.parseInt(hex.replace(/^#/, ""), 16);
  const fade = (channel: number) => Math.round(channel * (1 - black));
  return `rgb(${fade((value >> 16) & 0xff)}, ${fade((value >> 8) & 0xff)}, ${fade(value & 0xff)})`;
}

/**
 * A place's picture in the order of what exists: its photo, then a backdrop of
 * its kind's colour with its glyph. `framed` is the full-bleed card, whose
 * white caption needs a deep backdrop; unframed is the list row's tile.
 *
 * The labelled "reference image" per kind that the native apps try before the
 * backdrop is not here: the server serves no `/media/categories` files.
 */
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
  const uri = place.imageUrl;
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const showImage = uri !== null && failedUri !== uri;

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
              as={categoryIcon(place.categoryIcon)}
              size={40}
              color="rgba(255, 255, 255, 0.9)"
              strokeWidth={1.75}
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
            as={categoryIcon(place.categoryIcon)}
            size={28}
            color={look.ink}
          />
        </View>
      )}
      {showImage ? (
        <Image
          source={uri}
          recyclingKey={uri}
          style={styles.fill}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={150}
          onError={() => setFailedUri(uri)}
          accessible={false}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFillObject },
  center: { alignItems: "center", justifyContent: "center" },
  glyph: { transform: [{ translateY: -26 }] },
});

import { StyleSheet, View } from "react-native";
import { MissingPhotoBadge, useCoverPhoto } from "@/ui/cover-photo";
import { categoryIcon, Icon } from "@/ui/icon";
import { badgeColors, pinTone, useTheme, withAlpha } from "@/ui/theme";
import type { DiscoverPlace } from "./data";

/** The badge's inset on a card's no-photo tile. */
const FRAMED_INSET = 16;
/** The category glyph drawn as a watermark that bleeds off the card. */
const WATERMARK = 160;
const WATERMARK_BLEED = -28;

/**
 * A place's picture filling its parent. Without a photo, `framed` (a card)
 * is a tile in the category's colour, shaded diagonally, with its glyph as a
 * large white 12 % watermark bleeding off the bottom-right, and the add-photo
 * badge at the top-right; a row's small
 * slot is the soft wash with the glyph centred.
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
  const photo = useCoverPhoto(place.imageUrl);

  return (
    <View style={StyleSheet.absoluteFill}>
      {framed ? (
        <View
          style={[
            styles.fill,
            {
              backgroundColor: tone,
              experimental_backgroundImage:
                "linear-gradient(160deg, rgba(255, 255, 255, 0.16), rgba(0, 0, 0, 0.2))",
            },
          ]}
        >
          <View style={styles.watermark}>
            <Icon
              name={categoryIcon(place.categoryIcon)}
              size={WATERMARK}
              color="rgba(255, 255, 255, 0.12)"
              weight="semibold"
            />
          </View>
          {place.imageUrl ? null : (
            <MissingPhotoBadge
              color={place.categoryColor}
              size={28}
              onMap
              style={styles.badge}
            />
          )}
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
  watermark: {
    position: "absolute",
    right: WATERMARK_BLEED,
    bottom: WATERMARK_BLEED,
  },
  badge: { position: "absolute", top: FRAMED_INSET, right: FRAMED_INSET },
});

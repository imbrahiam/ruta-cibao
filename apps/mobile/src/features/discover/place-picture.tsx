import { StyleSheet, View } from "react-native";
import { MissingPhotoBadge, useCoverPhoto } from "@/ui/cover-photo";
import { categoryIcon, Icon } from "@/ui/icon";
import { badgeColors, pinTone, useTheme, withAlpha } from "@/ui/theme";
import type { DiscoverPlace } from "./data";

/** The glyph and badge inset on a card's no-photo tile. */
const FRAMED_INSET = 16;

/**
 * A place's picture filling its parent. Without a photo, `framed` (a card)
 * is a solid tile in the category's colour with its glyph at the top-left,
 * clear of the name, and the add-photo badge at the top-right; a row's small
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
        <View style={[styles.fill, { backgroundColor: tone }]}>
          <View style={styles.glyph}>
            <Icon
              name={categoryIcon(place.categoryIcon)}
              size={28}
              color="rgba(255, 255, 255, 0.7)"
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
  glyph: { position: "absolute", top: FRAMED_INSET, left: FRAMED_INSET },
  badge: { position: "absolute", top: FRAMED_INSET, right: FRAMED_INSET },
});

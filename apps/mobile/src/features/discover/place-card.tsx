import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import {
  MissingPhotoBadge,
  PhotoFallback,
  useCoverPhotoState,
} from "@/ui/cover-photo";
import { Facts, townFact } from "@/ui/facts";
import { categoryIcon } from "@/ui/icon";
import { ACTIVITY_LEAD, ActivityRow } from "@/ui/list";
import { PressableScale } from "@/ui/pressable";
import { OVER_PHOTO } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { motion, radius, raised, space, useTheme } from "@/ui/theme";
import type { DiscoverPlace } from "./data";
import { PlacePicture } from "./place-picture";

export const PLACE_CARD = {
  width: 238,
  height: 244,
  /** A shelf where no place has a photo: the symbol and a two-line caption. */
  compactHeight: 176,
  radius: radius.hero,
} as const;

/** Without a photo, the kind's symbol at the top-left, on the caption's edge. */
const GLYPH = 40;
const INSET = space.md;
/** The add-photo cue's inset from the card's corner. */
const BADGE_INSET = 14;

/**
 * An editorial place card. With a photo: the picture full-bleed (shimmering
 * while it loads), a scrim at the bottom and the caption in white. Without
 * one: the kind's symbol on a quiet neutral surface and the caption in the
 * page's ink, never a dark slab or a borrowed photo. Only a place that has no
 * photo at all gets the add-photo cue and says so to screen readers; one whose
 * photo failed to load just draws the symbol. The caption is the name, then
 * what it is and where as two facts, each with its glyph; they share a line
 * when both fit and take one each when they do not. It opens the place's
 * page.
 */
export function PlaceCard({
  place,
  onPress,
  width = PLACE_CARD.width,
  height = PLACE_CARD.height,
}: {
  place: DiscoverPlace;
  onPress: () => void;
  width?: number;
  height?: number;
}) {
  const t = useTranslations("discover");
  const tm = useTranslations("map");
  const { scheme } = useTheme();
  const { photo, status } = useCoverPhotoState(place.imageUrl, {
    shimmer: true,
  });
  const drawn = status === "loading" || status === "loaded";
  const missing = !place.imageUrl;
  const meta = t("placeMeta", {
    category: place.categoryName,
    town: place.municipalityName,
  });
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={motion.cardPressScale}
      haptic="none"
      testID={`discover-place-${place.slug}`}
      accessibilityRole="button"
      accessibilityLabel={
        missing
          ? `${place.name}, ${meta}. ${tm("noPhoto")}`
          : `${place.name}, ${meta}`
      }
      style={[styles.card, raised(scheme), { width, height }]}
    >
      <View style={styles.clip}>
        {drawn ? (
          <>
            {photo}
            <View
              pointerEvents="none"
              style={[
                styles.scrim,
                { experimental_backgroundImage: OVER_PHOTO.scrimBottom },
              ]}
            />
          </>
        ) : (
          <>
            <PhotoFallback
              icon={categoryIcon(place.categoryIcon)}
              color={place.categoryColor}
              glyph={GLYPH}
              style={styles.stage}
            />
            {missing ? (
              <MissingPhotoBadge
                color={place.categoryColor}
                size={28}
                style={styles.badge}
              />
            ) : null}
          </>
        )}
        <View style={styles.caption}>
          <Text
            variant="title3"
            weight="700"
            tone={drawn ? "onInk" : "primary"}
            numberOfLines={2}
          >
            {place.name}
          </Text>
          <Facts
            tone={drawn ? "onInk" : "secondary"}
            facts={[
              {
                text: place.categoryName,
                icon: categoryIcon(place.categoryIcon),
              },
              townFact(place.municipalityName),
            ]}
          />
        </View>
      </View>
    </PressableScale>
  );
}

/**
 * A place as a list row, for large text where a shelf of cards would clip:
 * a 48 photo, the name, and the kind and town as facts.
 */
export function PlaceRow({
  place,
  onPress,
}: {
  place: DiscoverPlace;
  onPress: () => void;
}) {
  return (
    <ActivityRow
      testID={`discover-place-${place.slug}`}
      title={place.name}
      facts={[
        { text: place.categoryName, icon: categoryIcon(place.categoryIcon) },
        townFact(place.municipalityName),
      ]}
      accessibilityLabel={`${place.name}, ${place.categoryName}, ${place.municipalityName}`}
      onPress={onPress}
      leading={
        <View style={styles.rowImage} accessibilityElementsHidden>
          <PlacePicture place={place} />
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  rowImage: {
    width: ACTIVITY_LEAD,
    height: ACTIVITY_LEAD,
    borderRadius: radius.option,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  card: { borderRadius: PLACE_CARD.radius, borderCurve: "continuous" },
  clip: {
    flex: 1,
    borderRadius: PLACE_CARD.radius,
    borderCurve: "continuous",
    overflow: "hidden",
    justifyContent: "flex-end",
  },
  scrim: { position: "absolute", left: 0, right: 0, bottom: 0, height: "60%" },
  stage: {
    alignItems: "flex-start",
    justifyContent: "flex-start",
    padding: INSET,
  },
  badge: { position: "absolute", top: BADGE_INSET, right: BADGE_INSET },
  caption: { padding: space.md, gap: space.xs },
});

import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { ModelSlot } from "@/ui/category-model";
import { MissingPhotoBadge, useCoverPhoto } from "@/ui/cover-photo";
import { categoryIcon, Icon, type IconName } from "@/ui/icon";
import { ActivityRow } from "@/ui/list";
import { PressableScale } from "@/ui/pressable";
import { Text } from "@/ui/text";
import {
  badgeColors,
  motion,
  pinTone,
  radius,
  raised,
  useTheme,
} from "@/ui/theme";
import type { DiscoverPlace } from "./data";
import { PlacePicture } from "./place-picture";

export const PLACE_CARD = {
  width: 238,
  height: 244,
  radius: radius.card,
} as const;

/** A place's photo in a list row at large text. */
const ROW_IMAGE = 72;

/** White at 85 % for the line under the name, over a photo. */
const META_INK = "rgba(255, 255, 255, 0.85)";
/** Without a photo, the model takes this share of the card's shorter side... */
const MODEL_PORTION = 0.4;
/** ...and stands this far from the top, clear of a two-line caption. */
const MODEL_TOP = 20;
/** The add-photo cue's inset from the card's corner. */
const BADGE_INSET = 14;

/**
 * An editorial place card. With a photo: the picture full-bleed, a scrim at
 * the bottom and the caption in white. Without one (none yet, or it failed):
 * the kind's model on the kind's soft wash, the caption in the page's ink and
 * the add-photo cue at the corner, so it reads as a card and never as a dark
 * slab or a borrowed photo. The caption is the name, then what it is and
 * where as two facts, each with its glyph; they share a line when both fit
 * and take one each when they do not. It opens the place's page.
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
  const { colors, scheme } = useTheme();
  const photo = useCoverPhoto(place.imageUrl);
  const tone = pinTone(place.categoryColor);
  const meta = t("placeMeta", {
    category: place.categoryName,
    town: place.municipalityName,
  });
  const facts = photo
    ? { glyph: META_INK, text: META_INK }
    : { glyph: badgeColors(tone, scheme).ink, text: colors.textSecondary };
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={motion.cardPressScale}
      haptic="none"
      accessibilityRole="button"
      accessibilityLabel={
        photo
          ? `${place.name}, ${meta}`
          : `${place.name}, ${meta}. ${tm("noPhoto")}`
      }
      style={[styles.card, raised(scheme), { width, height }]}
    >
      <View style={[styles.clip, photo ? { backgroundColor: tone } : null]}>
        {photo ? (
          <>
            {photo}
            <View
              pointerEvents="none"
              style={[
                styles.scrim,
                {
                  experimental_backgroundImage:
                    "linear-gradient(180deg, rgba(0, 0, 0, 0), rgba(0, 0, 0, 0.8))",
                },
              ]}
            />
          </>
        ) : (
          <>
            <ModelSlot
              icon={place.categoryIcon}
              color={place.categoryColor}
              portion={MODEL_PORTION}
              glyph={56}
              style={styles.stage}
            />
            <MissingPhotoBadge
              color={place.categoryColor}
              size={28}
              style={styles.badge}
            />
          </>
        )}
        <View style={styles.caption}>
          <Text
            variant="title3"
            weight="700"
            tone={photo ? "onInk" : "primary"}
            numberOfLines={2}
          >
            {place.name}
          </Text>
          <View style={styles.facts}>
            <Fact
              icon={categoryIcon(place.categoryIcon)}
              text={place.categoryName}
              ink={facts}
            />
            <Fact icon="building" text={place.municipalityName} ink={facts} />
          </View>
        </View>
      </View>
    </PressableScale>
  );
}

function Fact({
  icon,
  text,
  ink,
}: {
  icon: IconName;
  text: string;
  ink: { glyph: string; text: string };
}) {
  return (
    <View style={styles.fact}>
      <Icon name={icon} size={16} color={ink.glyph} weight="semibold" />
      <Text
        variant="label"
        weight="600"
        numberOfLines={1}
        style={[styles.meta, { color: ink.text }]}
      >
        {text}
      </Text>
    </View>
  );
}

/**
 * A place as a list row, for large text where a shelf of cards would clip:
 * a 72 photo, the name, and the kind and town on two lines.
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
      title={place.name}
      meta={`${place.categoryName}\n${place.municipalityName}`}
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
    width: ROW_IMAGE,
    height: ROW_IMAGE,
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
  stage: { justifyContent: "flex-start", paddingTop: MODEL_TOP },
  badge: { position: "absolute", top: BADGE_INSET, right: BADGE_INSET },
  caption: { padding: 16, gap: 4 },
  facts: { flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 2 },
  fact: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    maxWidth: "100%",
  },
  meta: { flexShrink: 1 },
});

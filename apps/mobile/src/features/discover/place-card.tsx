import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { categoryIcon, Icon, type IconName } from "@/ui/icon";
import { ActivityRow } from "@/ui/list";
import { PressableScale } from "@/ui/pressable";
import { Text } from "@/ui/text";
import { motion, radius, raised, useTheme } from "@/ui/theme";
import type { DiscoverPlace } from "./data";
import { PlacePicture } from "./place-picture";

export const PLACE_CARD = {
  width: 238,
  height: 244,
  radius: radius.card,
} as const;

/** A place's photo in a list row at large text. */
const ROW_IMAGE = 72;

/** White at 85 % for the line under the name. */
const META_INK = "rgba(255, 255, 255, 0.85)";

/**
 * An editorial place card: a full-bleed picture with a scrim at the bottom,
 * the name, and what it is and where as two facts, each with its glyph. They
 * share a line when both fit and take one each when they do not, so neither
 * is ever cut. It opens the place's page.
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
  const { scheme } = useTheme();
  const meta = t("placeMeta", {
    category: place.categoryName,
    town: place.municipalityName,
  });
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={motion.cardPressScale}
      haptic="none"
      accessibilityRole="button"
      accessibilityLabel={`${place.name}, ${meta}`}
      style={[styles.card, raised(scheme), { width, height }]}
    >
      <View style={styles.clip}>
        <PlacePicture place={place} framed />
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
        <View style={styles.caption}>
          <Text
            variant="title"
            weight="700"
            tone="onInk"
            numberOfLines={2}
            style={styles.name}
          >
            {place.name}
          </Text>
          <View style={styles.facts}>
            <Fact
              icon={categoryIcon(place.categoryIcon)}
              text={place.categoryName}
            />
            <Fact icon="building" text={place.municipalityName} />
          </View>
        </View>
      </View>
    </PressableScale>
  );
}

function Fact({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.fact}>
      <Icon name={icon} size={16} color={META_INK} weight="semibold" />
      <Text
        variant="label"
        weight="600"
        numberOfLines={1}
        style={[styles.meta, { color: META_INK }]}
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
  caption: { padding: 16, gap: 4 },
  name: { fontSize: 20, lineHeight: 25 },
  facts: { flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 2 },
  fact: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    maxWidth: "100%",
  },
  meta: { flexShrink: 1 },
});

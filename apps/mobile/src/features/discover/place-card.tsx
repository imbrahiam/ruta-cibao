import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { categoryIcon, Icon } from "@/ui/icon";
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

/** White at 85 % for the line under the name. */
const META_INK = "rgba(255, 255, 255, 0.85)";

/**
 * An editorial place card: a full-bleed picture with a scrim at the bottom,
 * the name and one line saying what it is and where ("Parque o plaza en
 * Monción"). It opens the place's page.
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
          <View style={styles.line}>
            <Icon
              name={categoryIcon(place.categoryIcon)}
              size={16}
              color={META_INK}
              weight="semibold"
            />
            <Text
              variant="label"
              weight="600"
              numberOfLines={1}
              style={[styles.meta, { color: META_INK }]}
            >
              {meta}
            </Text>
          </View>
        </View>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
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
  line: { flexDirection: "row", alignItems: "center", gap: 6 },
  meta: { flexShrink: 1 },
});

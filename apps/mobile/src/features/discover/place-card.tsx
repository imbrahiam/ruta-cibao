import { MapPin } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { categoryIcon, Icon } from "@/ui/icon";
import { PressableScale } from "@/ui/pressable";
import { Text } from "@/ui/text";
import { motion, pinTone, radius, raised, toward, useTheme } from "@/ui/theme";
import type { DiscoverPlace } from "./data";
import { PlacePicture } from "./place-picture";

export const PLACE_CARD = {
  width: 238,
  height: 244,
  radius: radius.card,
} as const;

/**
 * An editorial place card: a full-bleed picture with a scrim at the bottom so
 * the name, its kind and its town sit cleanly inside the frame.
 */
export function PlaceCard({
  place,
  onPress,
}: {
  place: DiscoverPlace;
  onPress: () => void;
}) {
  const t = useTranslations("discover");
  const { scheme } = useTheme();
  const tone = pinTone(place.categoryColor);
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={motion.cardPressScale}
      haptic="none"
      accessibilityRole="button"
      accessibilityLabel={`${place.name}, ${place.categoryName}, ${place.municipalityName}`}
      accessibilityHint={t("openMap")}
      style={[
        styles.card,
        raised(scheme),
        { width: PLACE_CARD.width, height: PLACE_CARD.height },
      ]}
    >
      <View style={styles.clip}>
        <PlacePicture place={place} framed />
        <View
          pointerEvents="none"
          style={[
            styles.scrim,
            {
              experimental_backgroundImage:
                "linear-gradient(180deg, rgba(0, 0, 0, 0), rgba(0, 0, 0, 0.86))",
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
              as={categoryIcon(place.categoryIcon)}
              size={16}
              color={toward(tone, 0.45)}
              strokeWidth={2.4}
            />
            <Text variant="label" tone="onInk" weight="600" numberOfLines={1}>
              {place.categoryName}
            </Text>
          </View>
          <View style={styles.line}>
            <Icon as={MapPin} size={16} color="rgba(255, 255, 255, 0.85)" />
            <Text variant="label" tone="onInk" weight="600" numberOfLines={1}>
              {place.municipalityName}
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
  scrim: { position: "absolute", left: 0, right: 0, bottom: 0, height: "62%" },
  caption: { padding: 16, gap: 6 },
  name: { fontSize: 20, lineHeight: 25 },
  line: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
  },
});

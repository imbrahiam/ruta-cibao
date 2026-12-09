import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Facts, townFact } from "@/ui/facts";
import { PlaceThumb } from "@/ui/place-thumb";
import { PressableScale } from "@/ui/pressable";
import { Text } from "@/ui/text";
import { space } from "@/ui/theme";

export type PlaceRowItem = {
  slug: string;
  name: string;
  categoryName: string;
  categoryIcon: string;
  municipalityName: string;
  categoryColor?: string;
  thumbnailUrl?: string | null;
  thumbnailSource?: "app" | "google" | null;
};

/** One place in a list: category badge, name, category and municipality. */
export function PlaceListRow({ item }: { item: PlaceRowItem }) {
  return (
    <PressableScale
      onPress={() => router.push(`/place/${item.slug}`)}
      scaleTo={0.985}
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${item.categoryName}, ${item.municipalityName}`}
      style={styles.row}
    >
      <PlaceThumb
        thumbnailUrl={item.thumbnailUrl}
        source={item.thumbnailSource}
        icon={item.categoryIcon}
        color={item.categoryColor}
        size={40}
      />
      <View style={styles.text}>
        <Text variant="body" weight="600" numberOfLines={1}>
          {item.name}
        </Text>
        <Facts
          facts={[{ text: item.categoryName }, townFact(item.municipalityName)]}
        />
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md - 4,
    paddingVertical: space.sm + 2,
  },
  text: { flex: 1, gap: 1 },
});

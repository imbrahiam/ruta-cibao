import { StyleSheet, View } from "react-native";
import { CategoryBadge } from "@/ui/category-badge";
import { PressableScale } from "@/ui/pressable";
import { Text } from "@/ui/text";
import type { DiscoverCategory } from "./data";

export const CATEGORY_TILE = { width: 80, badge: 58 } as const;

/** A kind of place: its glyph on a soft wash of its own colour, and its name. */
export function CategoryTile({
  category,
  onPress,
}: {
  category: DiscoverCategory;
  onPress: () => void;
}) {
  return (
    <PressableScale
      onPress={onPress}
      haptic="selection"
      accessibilityRole="button"
      accessibilityLabel={category.name}
      style={styles.tile}
    >
      <CategoryBadge
        icon={category.icon}
        color={category.color}
        size={CATEGORY_TILE.badge}
      />
      <View style={styles.label}>
        <Text
          variant="footnote"
          weight="500"
          align="center"
          numberOfLines={2}
          maxFontSizeMultiplier={1.4}
        >
          {category.name}
        </Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  tile: { width: CATEGORY_TILE.width, alignItems: "center", gap: 7 },
  label: { width: 76, minHeight: 36, alignItems: "center" },
});

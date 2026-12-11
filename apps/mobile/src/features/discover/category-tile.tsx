import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { CategoryBadge } from "@/ui/category-badge";
import { PressableScale } from "@/ui/pressable";
import { Text } from "@/ui/text";
import { CONTROL_CAP, space } from "@/ui/theme";

export const CATEGORY_TILE = { width: 88, badge: 60, rowBadge: 36 } as const;

type TileCategory = {
  name: string;
  icon: string | null | undefined;
  color?: string | null;
};

/**
 * A kind of place: its glyph on a soft wash of its own colour, and its name.
 * `row` is the one-line form (36 tile, label, count on the right) for the
 * search grid and for large text, where the shelf of tiles becomes a list.
 */
export function CategoryTile({
  category,
  onPress,
  layout = "tile",
  count,
  badge,
}: {
  category: TileCategory;
  onPress: () => void;
  layout?: "tile" | "row";
  /** Row only: how many places, right-aligned. */
  count?: number;
  /** Row only: a glyph other than the category's (the routes tile). */
  badge?: ReactNode;
}) {
  if (layout === "row") {
    return (
      <PressableScale
        onPress={onPress}
        haptic="selection"
        accessibilityRole="button"
        accessibilityLabel={
          count ? `${category.name}, ${count}` : category.name
        }
        style={styles.row}
      >
        {badge ?? (
          <CategoryBadge
            icon={category.icon}
            color={category.color}
            size={CATEGORY_TILE.rowBadge}
          />
        )}
        <Text
          variant="body"
          weight="600"
          numberOfLines={2}
          lineBreakStrategyIOS="standard"
          maxFontSizeMultiplier={CONTROL_CAP}
          style={styles.rowLabel}
        >
          {category.name}
        </Text>
        {count ? (
          <Text variant="callout" tone="secondary" tabular>
            {count}
          </Text>
        ) : null}
      </PressableScale>
    );
  }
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
          variant="body"
          weight="600"
          align="center"
          numberOfLines={2}
          lineBreakStrategyIOS="standard"
          maxFontSizeMultiplier={CONTROL_CAP}
        >
          {category.name}
        </Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  tile: { width: CATEGORY_TILE.width, alignItems: "center", gap: 7 },
  label: { width: 88, minHeight: 44, alignItems: "center" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md - 4,
    minHeight: 48,
    paddingVertical: space.xs,
  },
  rowLabel: { flex: 1 },
});

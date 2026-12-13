import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { CategoryBadge } from "@/ui/category-badge";
import { ModelSlot } from "@/ui/category-model";
import { useCoverPhoto } from "@/ui/cover-photo";
import { PressableScale } from "@/ui/pressable";
import { Text } from "@/ui/text";
import { CONTROL_CAP, space, useTheme } from "@/ui/theme";

export const CATEGORY_TILE = { width: 88, badge: 60, rowBadge: 36 } as const;

type TileCategory = {
  name: string;
  icon: string | null | undefined;
  color?: string | null;
};

/** The kind's glyph on the corner of its photo. */
const MARK = { tile: 26, ring: 2 } as const;

/**
 * A kind's picture: a photo of one of its own places filling the tile, with
 * the kind's glyph on a solid disc at its corner so the colour still says
 * which kind it is. Without a photo (none yet, or it failed to load) it is
 * the kind's model on its soft wash, so every kind still has a picture.
 */
function CategoryPicture({
  category,
  imageUrl,
  size,
  mark,
}: {
  category: TileCategory;
  imageUrl?: string | null;
  size: number;
  /** The corner glyph's size; a row's small photo goes without (its name is beside it). */
  mark?: number;
}) {
  const { colors } = useTheme();
  const photo = useCoverPhoto(imageUrl);
  if (!photo) {
    return (
      <View
        style={[
          styles.drawn,
          { width: size, height: size, borderRadius: size * 0.3 },
        ]}
      >
        <ModelSlot
          icon={category.icon}
          color={category.color}
          portion={0.74}
          glyph={Math.round(size * 0.52)}
        />
      </View>
    );
  }
  return (
    <View
      style={{ width: size, height: size }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View
        style={[
          styles.photo,
          { borderRadius: size * 0.3, backgroundColor: colors.paper3 },
        ]}
      >
        {photo}
      </View>
      {mark ? (
        <View
          style={[
            styles.mark,
            {
              borderRadius: mark * 0.3 + MARK.ring,
              backgroundColor: colors.page,
            },
          ]}
        >
          <CategoryBadge
            icon={category.icon}
            color={category.color}
            size={mark}
            inverse
          />
        </View>
      ) : null}
    </View>
  );
}

/**
 * A kind of place: a photo of one of its places (or its model on a soft wash
 * of its own colour), and its name.
 * `row` is the one-line form (36 tile, label, count on the right) for the
 * search grid and for large text, where the shelf of tiles becomes a list.
 */
export function CategoryTile({
  category,
  onPress,
  layout = "tile",
  count,
  badge,
  imageUrl,
}: {
  category: TileCategory;
  /** A photo of one place of this kind. */
  imageUrl?: string | null;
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
        accessibilityRole="button"
        accessibilityLabel={
          count ? `${category.name}, ${count}` : category.name
        }
        style={styles.row}
      >
        {badge ?? (
          <CategoryPicture
            category={category}
            imageUrl={imageUrl}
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
      accessibilityRole="button"
      accessibilityLabel={category.name}
      style={styles.tile}
    >
      <CategoryPicture
        category={category}
        imageUrl={imageUrl}
        size={CATEGORY_TILE.badge}
        mark={MARK.tile}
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
  drawn: { borderCurve: "continuous", overflow: "hidden" },
  photo: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  mark: {
    position: "absolute",
    right: -MARK.ring - 2,
    bottom: -MARK.ring - 2,
    padding: MARK.ring,
    borderCurve: "continuous",
  },
});

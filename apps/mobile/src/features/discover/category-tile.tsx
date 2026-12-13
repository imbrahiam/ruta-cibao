import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { CategoryBadge } from "@/ui/category-badge";
import { PhotoFallback, useCoverPhoto } from "@/ui/cover-photo";
import { categoryIcon } from "@/ui/icon";
import { ACTIVITY_LEAD, ActivityRow } from "@/ui/list";
import { PressableScale } from "@/ui/pressable";
import { Text } from "@/ui/text";
import { CONTROL_CAP, space, TOUCH, useTheme } from "@/ui/theme";

export const CATEGORY_TILE = { width: 88, badge: 60 } as const;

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
 * which kind it is; it shimmers while the photo loads. Without a photo (none
 * yet, or it failed to load) it is the kind's symbol in its ink on a quiet
 * neutral surface.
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
  const photo = useCoverPhoto(imageUrl, { shimmer: true });
  if (!photo) {
    return (
      <View
        style={[
          styles.drawn,
          { width: size, height: size, borderRadius: size * 0.3 },
        ]}
      >
        <PhotoFallback
          icon={categoryIcon(category.icon)}
          color={category.color}
          glyph={Math.round(size * 0.46)}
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
 * A kind of place: a photo of one of its places (or its symbol on a quiet
 * neutral surface), and its name.
 * `row` is the list form (48 picture, label, count on the right) for large
 * text, where the shelf of tiles becomes a list; it is an `ActivityRow`, so
 * it belongs in a `RowGroup`.
 */
export function CategoryTile({
  id,
  category,
  onPress,
  layout = "tile",
  count,
  badge,
  imageUrl,
}: {
  /** The kind's id, for the test id. */
  id: string;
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
    // A row of the large-text list: put it in a `RowGroup`.
    return (
      <ActivityRow
        testID={`discover-category-${id}`}
        title={category.name}
        accessibilityLabel={
          count !== undefined ? `${category.name}, ${count}` : category.name
        }
        onPress={onPress}
        leading={
          badge ?? (
            <CategoryPicture
              category={category}
              imageUrl={imageUrl}
              size={ACTIVITY_LEAD}
            />
          )
        }
        trailing={
          count !== undefined ? (
            <Text variant="callout" tone="secondary" tabular>
              {count}
            </Text>
          ) : undefined
        }
      />
    );
  }
  return (
    <PressableScale
      onPress={onPress}
      testID={`discover-category-${id}`}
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
          variant="bodyStrong"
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
  tile: {
    width: CATEGORY_TILE.width,
    alignItems: "center",
    gap: space.sm - 1,
  },
  label: { width: CATEGORY_TILE.width, minHeight: TOUCH, alignItems: "center" },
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

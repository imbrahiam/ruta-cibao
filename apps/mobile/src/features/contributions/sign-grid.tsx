import { StyleSheet, View } from "react-native";
import { TrafficBadge, trafficSignKind } from "@/features/map/traffic-signs";
import { Icon } from "@/ui/icon";
import { ACTIVITY_LEAD } from "@/ui/list";
import { PressableScale } from "@/ui/pressable";
import { Skeleton } from "@/ui/states";
import { Text } from "@/ui/text";
import { radius, raised, space, useLargeText, useTheme } from "@/ui/theme";

/** The sign's tile: the same 48 as a category's glyph tile and a notice's row. */
const SIGN = ACTIVITY_LEAD;
const TILE_HEIGHT = 112;
/** Where the selected ring grows to: padding gives up 1 pt as the border grows. */
const TILE_PAD = 8;

type Category = { id: string; name: string; icon?: string | null };

/**
 * What is on the road, as a grid of the same sign tiles the notice rows draw
 * (`TrafficBadge`): three across,
 * the pick outlined in pine on the soft pine with a check, so it reads without
 * colour too. In light the other tiles keep a 1 pt line, so a white card still
 * has an edge. At large text the grid becomes one row per sign (the sign, then
 * its name on one or two lines), as the consultation's category step does.
 */
export function SignGrid({
  categories,
  selected,
  onSelect,
}: {
  categories: readonly Category[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const { colors, scheme } = useTheme();
  const row = useLargeText();
  return (
    <View style={styles.grid} accessibilityRole="radiogroup">
      {categories.map((category) => {
        const picked = category.id === selected;
        return (
          <PressableScale
            key={category.id}
            onPress={() => onSelect(category.id)}
            haptic="selection"
            accessibilityRole="radio"
            accessibilityLabel={category.name}
            accessibilityState={{ checked: picked }}
            testID={`traffic-category-${category.id}`}
            containerStyle={row ? styles.wide : styles.cell}
            style={styles.item}
          >
            <View
              style={[
                styles.tile,
                row && styles.rowTile,
                raised(scheme),
                {
                  backgroundColor: picked ? colors.brandSoft : colors.card,
                  borderColor: picked
                    ? colors.accentInk
                    : scheme === "light"
                      ? colors.line
                      : "transparent",
                },
                // The ring grows inward by 1 pt; the sign stays where it was.
                picked ? styles.ring : styles.edge,
              ]}
            >
              <TrafficBadge
                kind={trafficSignKind(category.name, category.icon)}
                size={SIGN}
                shape="tile"
              />
              <Text
                variant={row ? "bodyStrong" : "callout"}
                weight="600"
                tone={picked ? "accent" : "primary"}
                align={row ? "left" : "center"}
                numberOfLines={2}
                style={row ? styles.rowName : undefined}
              >
                {category.name}
              </Text>
              {picked ? (
                <View
                  style={[styles.check, { backgroundColor: colors.accentInk }]}
                >
                  <Icon
                    name="check"
                    size={14}
                    color={colors.background}
                    weight="semibold"
                  />
                </View>
              ) : null}
            </View>
          </PressableScale>
        );
      })}
    </View>
  );
}

/** The grid's tiles while the signs load: the same cells, so nothing jumps when they arrive. */
export function SignGridSkeleton() {
  const row = useLargeText();
  return (
    <View style={styles.grid}>
      {[0, 1, 2, 3, 4, 5].map((key) => (
        <View key={key} style={row ? styles.wide : styles.cell}>
          <Skeleton height={row ? 72 : TILE_HEIGHT} rounded={radius.option} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: space.sm,
    marginHorizontal: -space.xs,
  },
  cell: { width: "33.333%", paddingHorizontal: space.xs },
  wide: { width: "100%", paddingHorizontal: space.xs },
  item: { alignSelf: "stretch" },
  tile: {
    minHeight: TILE_HEIGHT,
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
    borderRadius: radius.option,
    borderCurve: "continuous",
  },
  rowTile: {
    minHeight: 72,
    flexDirection: "row",
    justifyContent: "flex-start",
    gap: space.md,
  },
  rowName: { flex: 1, paddingRight: space.xl },
  edge: { borderWidth: 1, padding: TILE_PAD },
  ring: { borderWidth: 2, padding: TILE_PAD - 1 },
  check: {
    position: "absolute",
    top: space.sm,
    right: space.sm,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
});

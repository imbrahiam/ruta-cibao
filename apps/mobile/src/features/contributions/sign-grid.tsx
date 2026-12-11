import { StyleSheet, View } from "react-native";
import { TrafficSign, trafficSignKind } from "@/features/map/traffic-signs";
import { Icon } from "@/ui/icon";
import { PressableScale } from "@/ui/pressable";
import { Text } from "@/ui/text";
import { radius, raised, useTheme } from "@/ui/theme";

const SIGN = 44;

type Category = { id: string; name: string; icon?: string | null };

/**
 * What is on the road, as a grid of the same signs the map draws: three across,
 * the pick outlined in pine with a check, so it reads without colour too. In
 * light the other tiles keep a 1 pt line, so a white card still has an edge.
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
  return (
    <View style={styles.grid} accessibilityRole="radiogroup">
      {categories.map((category) => {
        const picked = category.id === selected;
        return (
          <PressableScale
            key={category.id}
            onPress={() => onSelect(category.id)}
            haptic="selection"
            scaleTo={0.96}
            accessibilityRole="radio"
            accessibilityLabel={category.name}
            accessibilityState={{ selected: picked }}
            testID={`traffic-category-${category.id}`}
            containerStyle={styles.cell}
            style={styles.item}
          >
            <View
              style={[
                styles.tile,
                raised(scheme),
                {
                  backgroundColor: colors.card,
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
              <TrafficSign
                kind={trafficSignKind(category.name, category.icon)}
                size={SIGN}
              />
              {picked ? (
                <View
                  style={[styles.check, { backgroundColor: colors.accent }]}
                >
                  <Icon
                    name="check"
                    size={14}
                    color="onAccent"
                    weight="semibold"
                  />
                </View>
              ) : null}
              <Text
                variant="callout"
                weight={picked ? "700" : "500"}
                align="center"
                numberOfLines={2}
              >
                {category.name}
              </Text>
            </View>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: 8,
    marginHorizontal: -4,
  },
  cell: { width: "33.333%", paddingHorizontal: 4 },
  item: { alignSelf: "stretch" },
  tile: {
    minHeight: 112,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    borderRadius: radius.option,
    borderCurve: "continuous",
  },
  edge: { borderWidth: 1, paddingHorizontal: 7, paddingVertical: 15 },
  ring: { borderWidth: 2, paddingHorizontal: 6, paddingVertical: 14 },
  check: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
});

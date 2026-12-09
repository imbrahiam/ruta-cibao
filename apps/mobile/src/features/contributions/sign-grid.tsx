import { Check } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { TrafficSign, trafficSignKind } from "@/features/map/traffic-signs";
import { Icon } from "@/ui/icon";
import { PressableScale } from "@/ui/pressable";
import { Text } from "@/ui/text";
import { useTheme } from "@/ui/theme";

const DISC = 76;
const SIGN = 42;

type Category = { id: string; name: string; icon?: string | null };

/**
 * What is on the road, as a grid of the same signs the map draws: three across,
 * the pick ringed in the accent with a check, so it reads without colour too.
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
  const { colors } = useTheme();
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
                styles.disc,
                {
                  backgroundColor: colors.paper2,
                  borderColor: picked ? colors.accent : "transparent",
                },
              ]}
            >
              <TrafficSign
                kind={trafficSignKind(category.name, category.icon)}
                size={SIGN}
              />
              {picked ? (
                <View
                  style={[
                    styles.check,
                    {
                      backgroundColor: colors.accent,
                      borderColor: colors.background,
                    },
                  ]}
                >
                  <Icon as={Check} size={13} color="onAccent" strokeWidth={3} />
                </View>
              ) : null}
            </View>
            <Text
              variant="callout"
              weight={picked ? "600" : "400"}
              align="center"
              numberOfLines={2}
            >
              {category.name}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: 14 },
  cell: { width: "33.333%", paddingHorizontal: 4 },
  item: { alignItems: "center", gap: 8 },
  disc: {
    width: DISC,
    height: DISC,
    borderRadius: DISC / 2,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  check: {
    position: "absolute",
    top: -4,
    right: -4,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
});

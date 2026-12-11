import { ScrollView, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { Skeleton, SkeletonLine } from "@/ui/states";
import { radius, space, useTheme } from "@/ui/theme";
import { CATEGORY_TILE } from "./category-tile";
import { PLACE_CARD } from "./place-card";
import { ROUTE_CARD } from "./route-card";
import { SectionTitle } from "./section-title";

const SLOTS = ["a", "b", "c", "d", "e", "f"] as const;
const CARDS = [
  {
    title: "routes",
    subtitle: "routesBody",
    size: ROUTE_CARD,
    lines: [164, 142, 96],
  },
  { title: "todo", size: PLACE_CARD, lines: [160, 94, 82] },
] as const;

/** What the feed looks like while it loads: tiles, two route cards, two place cards. */
export function DiscoverSkeleton() {
  const t = useTranslations("discover");
  const { colors } = useTheme();
  const bar = (width: number, height: number) => (
    <View
      key={width}
      style={{
        width,
        height,
        borderRadius: height / 2,
        backgroundColor: colors.paper2,
      }}
    />
  );
  return (
    <ScrollView
      scrollEnabled={false}
      contentContainerStyle={styles.content}
      accessibilityLabel={t("title")}
      accessibilityState={{ busy: true }}
    >
      <View style={styles.section}>
        <SectionTitle title={t("categories")} />
        <View style={styles.row}>
          {SLOTS.map((slot) => (
            <View key={slot} style={styles.tile}>
              <Skeleton
                width={CATEGORY_TILE.badge}
                height={CATEGORY_TILE.badge}
                rounded={CATEGORY_TILE.badge * 0.3}
              />
              <SkeletonLine width={50} lineHeight={18} barHeight={10} />
            </View>
          ))}
        </View>
      </View>
      {CARDS.map((card) => (
        <View key={card.title} style={styles.section}>
          <SectionTitle
            title={t(card.title)}
            subtitle={"subtitle" in card ? t(card.subtitle) : undefined}
          />
          <View style={styles.row}>
            {SLOTS.slice(0, 2).map((slot) => (
              <View key={slot} style={styles.slab}>
                <Skeleton
                  width={card.size.width}
                  height={card.size.height}
                  rounded={card.size.radius}
                />
                <View style={styles.overlay}>
                  {card.lines.map((width, index) =>
                    bar(width, index === 0 ? 13 : 10),
                  )}
                </View>
              </View>
            ))}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 18, paddingBottom: 32, gap: 30 },
  section: { gap: 12 },
  row: { flexDirection: "row", gap: 12, paddingHorizontal: space.gutter },
  tile: { width: CATEGORY_TILE.width, alignItems: "center", gap: 7 },
  slab: { borderRadius: radius.card },
  overlay: { position: "absolute", left: 16, right: 16, bottom: 16, gap: 9 },
});

import { ScrollView, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { Skeleton, SkeletonLine } from "@/ui/states";
import { radius, space, useTheme } from "@/ui/theme";
import { CATEGORY_TILE } from "./category-tile";
import { PLACE_CARD } from "./place-card";
import { ROUTE_CARD } from "./route-card";
import { SectionTitle } from "./section-title";

const SLOTS = ["a", "b", "c", "d", "e", "f"] as const;

/** What the feed looks like while it loads: tiles, two route cards, two place cards. */
export function DiscoverSkeleton() {
  const t = useTranslations("discover");
  const { colors } = useTheme();
  const bar = (width: number, height: number) => (
    <View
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
          {SLOTS.slice(0, 6).map((slot) => (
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
      <View style={styles.section}>
        <SectionTitle title={t("routes")} subtitle={t("routesBody")} />
        <View style={styles.row}>
          {SLOTS.slice(0, 2).map((slot) => (
            <View key={slot} style={styles.slab}>
              <Skeleton
                width={ROUTE_CARD.width}
                height={ROUTE_CARD.height}
                rounded={ROUTE_CARD.radius}
              />
              <View style={styles.overlay}>
                {bar(164, 13)}
                {bar(142, 10)}
                {bar(96, 10)}
              </View>
            </View>
          ))}
        </View>
      </View>
      <View style={styles.section}>
        <SectionTitle title={t("todo")} />
        <View style={styles.row}>
          {SLOTS.slice(0, 2).map((slot) => (
            <View key={slot} style={styles.slab}>
              <Skeleton
                width={PLACE_CARD.width}
                height={PLACE_CARD.height}
                rounded={PLACE_CARD.radius}
              />
              <View style={styles.overlay}>
                {bar(160, 13)}
                {bar(94, 10)}
                {bar(82, 10)}
              </View>
            </View>
          ))}
        </View>
      </View>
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

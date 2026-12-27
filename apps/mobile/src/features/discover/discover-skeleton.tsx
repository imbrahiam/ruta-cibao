import { ScrollView, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { EdgeFades } from "@/ui/edge-fade";
import { ACTIVITY_LEAD, GroupHeader } from "@/ui/list";
import { RowsSkeleton } from "@/ui/rows-skeleton";
import { Skeleton, SkeletonLine } from "@/ui/states";
import { TabScrollMarker } from "@/ui/tab-scroll";
import { raised, space, useLargeText, useTheme } from "@/ui/theme";
import { CATEGORY_TILE } from "./category-tile";
import { PLACE_CARD } from "./place-card";
import { ROUTE_CARD } from "./route-card";
import { SECTION_LOOK, SHELF_LOOK } from "./section-look";
import { SHELF_GAP, SHELF_ROOM } from "./shelf-row";

/** Tiles and cards that fit a phone's width and a half: the rest runs off the edge. */
const TILES = 5;
const CARDS = 2;
const SECTIONS = [
  { title: "routes", look: SECTION_LOOK.routes, size: ROUTE_CARD },
  { title: "todo", look: SHELF_LOOK.todo, size: PLACE_CARD },
] as const;

/**
 * What the feed looks like while it loads: the real section titles with their
 * glyphs, tiles and cards that run off the edge as the shelves do (or rows
 * at a large text size). A card is a shimmering photo over two caption bars,
 * on the card colour.
 */
export function DiscoverSkeleton() {
  const t = useTranslations("discover");
  const { colors, scheme } = useTheme();
  const large = useLargeText();
  const fade = (
    <EdgeFades color={colors.page} width={space.gutter} start={false} />
  );
  return (
    <TabScrollMarker>
      <ScrollView
        scrollEnabled={false}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        accessibilityLabel={t("title")}
        accessibilityState={{ busy: true }}
      >
        <View>
          <GroupHeader
            title={t("categories")}
            first
            inset
            icon={SECTION_LOOK.categories.icon}
            tone={SECTION_LOOK.categories.tone}
          />
          {large ? (
            <View style={styles.list}>
              <RowsSkeleton rows={3} lead={ACTIVITY_LEAD} />
            </View>
          ) : (
            <View style={styles.frame}>
              <View style={styles.row}>
                {Array.from({ length: TILES }, (_, index) => (
                  <View
                    // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
                    key={index}
                    style={styles.tile}
                  >
                    <Skeleton
                      width={CATEGORY_TILE.badge}
                      height={CATEGORY_TILE.badge}
                      rounded={CATEGORY_TILE.badge * 0.3}
                    />
                    <SkeletonLine width={50} lineHeight={18} barHeight={10} />
                  </View>
                ))}
              </View>
              {fade}
            </View>
          )}
        </View>
        {SECTIONS.map((section) => (
          <View key={section.title}>
            <GroupHeader
              title={t(section.title)}
              inset
              icon={section.look.icon}
              tone={section.look.tone}
            />
            {large ? (
              <View style={styles.list}>
                <RowsSkeleton rows={2} lead={ACTIVITY_LEAD} />
              </View>
            ) : (
              <View style={styles.frame}>
                <View style={styles.row}>
                  {Array.from({ length: CARDS }, (_, index) => (
                    <View
                      // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
                      key={index}
                      style={[
                        styles.card,
                        raised(scheme),
                        {
                          width: section.size.width,
                          height: section.size.height,
                          borderRadius: section.size.radius,
                          backgroundColor: colors.card,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.clip,
                          { borderRadius: section.size.radius },
                        ]}
                      >
                        <Skeleton
                          height={section.size.height * 0.6}
                          rounded={0}
                        />
                        <View style={styles.caption}>
                          <SkeletonLine width="70%" />
                          <SkeletonLine width="45%" />
                        </View>
                      </View>
                    </View>
                  ))}
                </View>
                {fade}
              </View>
            )}
          </View>
        ))}
      </ScrollView>
    </TabScrollMarker>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: space.xl },
  list: { paddingHorizontal: space.gutter },
  frame: {
    overflow: "hidden",
    marginTop: -SHELF_ROOM.top,
    marginBottom: -SHELF_ROOM.bottom,
  },
  row: {
    flexDirection: "row",
    gap: SHELF_GAP,
    paddingHorizontal: space.gutter,
    paddingTop: SHELF_ROOM.top,
    paddingBottom: SHELF_ROOM.bottom,
  },
  tile: {
    width: CATEGORY_TILE.width,
    alignItems: "center",
    gap: space.sm - 1,
  },
  card: { borderCurve: "continuous" },
  clip: { flex: 1, overflow: "hidden", borderCurve: "continuous" },
  caption: { padding: space.md, gap: space.xs },
});

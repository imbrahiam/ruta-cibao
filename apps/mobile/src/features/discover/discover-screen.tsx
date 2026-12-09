import { router } from "expo-router";
import {
  BedDouble,
  Footprints,
  LayoutGrid,
  type LucideIcon,
  ShoppingBasket,
  Sparkles,
  Utensils,
  Wrench,
} from "lucide-react-native";
import type { ReactNode } from "react";
import { useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { isNetworkError } from "@/features/offline/fallback";
import { BrandHeader, HeaderFilters } from "@/ui/brand-header";
import { Rise } from "@/ui/rise";
import { ErrorStateView, StateView } from "@/ui/states";
import { Chip } from "@/ui/tags";
import { PIN_TONES, useTheme } from "@/ui/theme";
import { CATEGORY_TILE, CategoryTile } from "./category-tile";
import { type ShelfId, useDiscoverFeed } from "./data";
import { DiscoverSkeleton } from "./discover-skeleton";
import { openPlaceOnMap, openRouteOnMap } from "./open-on-map";
import { PLACE_CARD, PlaceCard } from "./place-card";
import { ROUTE_CARD, RouteCard } from "./route-card";
import { SectionTitle } from "./section-title";
import { ShelfRow } from "./shelf-row";

const SHELF_LOOK: Record<ShelfId, { icon: LucideIcon; tone: string }> = {
  todo: { icon: Sparkles, tone: PIN_TONES.ochre },
  eat: { icon: Utensils, tone: PIN_TONES.clay },
  shop: { icon: ShoppingBasket, tone: PIN_TONES.moss },
  stay: { icon: BedDouble, tone: PIN_TONES.sky },
  services: { icon: Wrench, tone: PIN_TONES.slate },
};

/**
 * The province without the map: a shortcut per kind of place, the eco routes
 * and shelves of cards for what you would go out for. Every card opens its
 * place or route on the map.
 */
export function DiscoverScreen() {
  const t = useTranslations("discover");
  const { colors } = useTheme();
  const [town, setTown] = useState<string | null>(null);
  const [pulling, setPulling] = useState(false);
  const feed = useDiscoverFeed(town);

  const header = (
    <BrandHeader
      title={t("title")}
      accessory={
        <HeaderFilters>
          <Chip
            label={t("all")}
            selected={town === null}
            onBrand
            onPress={() => setTown(null)}
          />
          {feed.towns.map((item) => (
            <Chip
              key={item.id}
              label={item.name}
              selected={town === item.id}
              onBrand
              onPress={() => setTown(item.id)}
            />
          ))}
        </HeaderFilters>
      }
    />
  );

  const openCategory = (id: string) =>
    router.push({
      pathname: "/discover/[category]",
      params: town ? { category: id, municipality: town } : { category: id },
    });

  let body: ReactNode;
  if (feed.loading) {
    body = <DiscoverSkeleton />;
  } else if (feed.error) {
    body = (
      <ErrorStateView
        offline={isNetworkError(feed.error)}
        onRetry={() => void feed.refresh()}
      />
    );
  } else if (feed.isEmpty) {
    body = (
      <StateView icon={LayoutGrid} title={t("empty")} body={t("emptyBody")} />
    );
  } else {
    body = (
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={pulling}
            tintColor={colors.accent}
            onRefresh={() => {
              setPulling(true);
              void feed.refresh().finally(() => setPulling(false));
            }}
          />
        }
      >
        {feed.categories.length > 0 ? (
          <Rise order={0} style={styles.section}>
            <SectionTitle title={t("categories")} />
            <ShelfRow itemWidth={CATEGORY_TILE.width} gap={6}>
              {feed.categories.map((category) => (
                <CategoryTile
                  key={category.id}
                  category={category}
                  onPress={() => openCategory(category.id)}
                />
              ))}
            </ShelfRow>
          </Rise>
        ) : null}
        {feed.routes.length > 0 ? (
          <Rise order={1} style={styles.section}>
            <SectionTitle
              title={t("routes")}
              subtitle={t("routesBody")}
              icon={Footprints}
              tone={PIN_TONES.trail}
            />
            <ShelfRow itemWidth={ROUTE_CARD.width}>
              {feed.routes.map((route) => (
                <RouteCard
                  key={route.id}
                  route={route}
                  onPress={() => openRouteOnMap(route.id)}
                />
              ))}
            </ShelfRow>
          </Rise>
        ) : null}
        {feed.shelves.map((shelf, index) => (
          <Rise
            key={shelf.id}
            order={Math.min(index + 2, 5)}
            style={styles.section}
          >
            <SectionTitle
              title={t(shelf.id)}
              icon={SHELF_LOOK[shelf.id].icon}
              tone={SHELF_LOOK[shelf.id].tone}
            />
            <ShelfRow itemWidth={PLACE_CARD.width}>
              {shelf.places.map((place) => (
                <PlaceCard
                  key={place.id}
                  place={place}
                  onPress={() => openPlaceOnMap(place.slug)}
                />
              ))}
            </ShelfRow>
          </Rise>
        ))}
      </ScrollView>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {header}
      <SafeAreaView edges={["left", "right"]} style={styles.screen}>
        {body}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingTop: 18, paddingBottom: 32, gap: 30 },
  section: { gap: 12 },
});

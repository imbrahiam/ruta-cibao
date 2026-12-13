import { router } from "expo-router";
import type { ReactNode } from "react";
import { useRef, useState } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { isNetworkError } from "@/features/offline/fallback";
import { BrandHeader, HeaderFilters } from "@/ui/brand-header";
import { EdgeFadeRow } from "@/ui/edge-fade";
import type { IconName } from "@/ui/icon";
import { useScrollEdge } from "@/ui/scroll-edge";
import { ErrorStateView, Reveal, StateView } from "@/ui/states";
import { TabScrollMarker } from "@/ui/tab-scroll";
import { Chip } from "@/ui/tags";
import { PIN_TONES, space, useLargeText, useTheme } from "@/ui/theme";
import { CategoryTile } from "./category-tile";
import { type ShelfId, useDiscoverFeed } from "./data";
import { DiscoverSkeleton } from "./discover-skeleton";
import { PLACE_CARD, PlaceCard, PlaceRow } from "./place-card";
import { ROUTE_CARD, RouteCard, RouteRow } from "./route-card";
import { SectionTitle } from "./section-title";
import { SHELF_GAP, ShelfRow } from "./shelf-row";

/** Cards grow with the reader's text size, up to 1.6 times. */
const MAX_CARD_SCALE = 1.6;

/**
 * How a shelf lays out its cards: one card takes the full width (a 16:9
 * place card), two share the row, three or more scroll at their own width.
 */
function useShelfLayout() {
  const { width, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const row = width - insets.left - insets.right - space.gutter * 2;
  const scale = Math.min(Math.max(fontScale, 1), MAX_CARD_SCALE);
  return {
    places(count: number) {
      const height = Math.round(PLACE_CARD.height * scale);
      if (count === 1)
        return {
          scroll: false,
          width: row,
          height: Math.round(((row * 9) / 16) * scale),
        };
      if (count === 2)
        return { scroll: false, width: (row - SHELF_GAP) / 2, height };
      return { scroll: true, width: PLACE_CARD.width, height };
    },
    // A route card's chips need its full width, so two still scroll.
    routes(count: number) {
      const height = Math.round(ROUTE_CARD.height * scale);
      if (count === 1) return { scroll: false, width: row, height };
      return { scroll: true, width: ROUTE_CARD.width, height };
    },
  };
}

const SHELF_LOOK: Record<ShelfId, { icon: IconName; tone: string }> = {
  todo: { icon: "sparkles", tone: PIN_TONES.ochre },
  eat: { icon: "utensils", tone: PIN_TONES.clay },
  shop: { icon: "shoppingBasket", tone: PIN_TONES.moss },
  stay: { icon: "bedDouble", tone: PIN_TONES.sky },
  services: { icon: "wrench", tone: PIN_TONES.slate },
};

/**
 * The province without the map: a shortcut per kind of place, the eco routes
 * and shelves of cards for what you would go out for. Every card opens its
 * place's or route's page.
 */
export function DiscoverScreen() {
  const t = useTranslations("discover");
  const { colors } = useTheme();
  const [town, setTown] = useState<string | null>(null);
  const [pulling, setPulling] = useState(false);
  const feed = useDiscoverFeed(town);
  const shelf = useShelfLayout();
  const large = useLargeText();
  const edge = useScrollEdge();
  // The feed fades in only when it replaces the skeleton.
  const waited = useRef(false);
  if (feed.loading) waited.current = true;

  const header = (
    <BrandHeader
      title={t("title")}
      scrolled={edge.scrolled}
      accessory={
        feed.towns.length > 0 ? (
          <HeaderFilters>
            <Chip
              label={t("all")}
              selected={town === null}
              onPress={() => setTown(null)}
            />
            {feed.towns.map((item) => (
              <Chip
                key={item.id}
                label={item.name}
                icon="building"
                selected={town === item.id}
                onPress={() => setTown(item.id)}
              />
            ))}
          </HeaderFilters>
        ) : undefined
      }
    />
  );

  const openPlace = (slug: string) =>
    router.push({ pathname: "/place/[slug]", params: { slug } });
  const openRoute = (id: string) =>
    router.push({ pathname: "/route/[id]", params: { id } });
  const openCategory = (id: string) =>
    router.push({
      pathname: "/discover/[category]",
      params: town ? { category: id, municipality: town } : { category: id },
    });

  let body: ReactNode;
  if (feed.loading) {
    body = <DiscoverSkeleton />;
  } else if (feed.error || feed.offline) {
    body = (
      <View style={styles.error}>
        <ErrorStateView
          layout="inline"
          offline={feed.offline || isNetworkError(feed.error)}
          onRetry={() => void feed.refresh()}
        />
      </View>
    );
  } else if (feed.isEmpty) {
    body = (
      <StateView
        icon="layoutGrid"
        title={t("empty")}
        body={t("emptyBody")}
        action={
          town === null
            ? undefined
            : { label: t("seeAll"), onPress: () => setTown(null) }
        }
      />
    );
  } else {
    const routes = shelf.routes(feed.routes.length);
    const content = (
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        onScroll={edge.onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={pulling}
            tintColor={colors.accentInk}
            onRefresh={() => {
              setPulling(true);
              void feed.refresh().finally(() => setPulling(false));
            }}
          />
        }
      >
        {feed.categories.length > 0 ? (
          <View style={styles.section}>
            <SectionTitle title={t("categories")} />
            {large ? (
              <View style={styles.list}>
                {feed.categories.map((category) => (
                  <CategoryTile
                    key={category.id}
                    layout="row"
                    category={category}
                    imageUrl={feed.covers.get(category.id)}
                    onPress={() => openCategory(category.id)}
                  />
                ))}
              </View>
            ) : (
              <EdgeFadeRow color={colors.page} gap={8}>
                {feed.categories.map((category) => (
                  <CategoryTile
                    key={category.id}
                    category={category}
                    imageUrl={feed.covers.get(category.id)}
                    onPress={() => openCategory(category.id)}
                  />
                ))}
              </EdgeFadeRow>
            )}
          </View>
        ) : null}
        {feed.routes.length > 0 ? (
          <View style={styles.section}>
            <SectionTitle
              title={t("routes")}
              icon="trail"
              tone={PIN_TONES.trail}
            />
            {large ? (
              <View style={styles.list}>
                {feed.routes.map((route) => (
                  <RouteRow
                    key={route.id}
                    route={route}
                    onPress={() => openRoute(route.id)}
                  />
                ))}
              </View>
            ) : (
              <ShelfRow itemWidth={routes.width} scroll={routes.scroll}>
                {feed.routes.map((route) => (
                  <RouteCard
                    key={route.id}
                    route={route}
                    width={routes.width}
                    height={routes.height}
                    onPress={() => openRoute(route.id)}
                  />
                ))}
              </ShelfRow>
            )}
          </View>
        ) : null}
        {feed.shelves.map((item) => {
          const cards = shelf.places(item.places.length);
          return (
            <View key={item.id} style={styles.section}>
              <SectionTitle
                title={t(item.id)}
                icon={SHELF_LOOK[item.id].icon}
                tone={SHELF_LOOK[item.id].tone}
              />
              {large ? (
                <View style={styles.list}>
                  {item.places.map((place) => (
                    <PlaceRow
                      key={place.id}
                      place={place}
                      onPress={() => openPlace(place.slug)}
                    />
                  ))}
                </View>
              ) : (
                <ShelfRow itemWidth={cards.width} scroll={cards.scroll}>
                  {item.places.map((place) => (
                    <PlaceCard
                      key={place.id}
                      place={place}
                      width={cards.width}
                      height={cards.height}
                      onPress={() => openPlace(place.slug)}
                    />
                  ))}
                </ShelfRow>
              )}
            </View>
          );
        })}
      </ScrollView>
    );
    // The marker's only child is the scroll view: the fade goes outside it.
    const marked = <TabScrollMarker>{content}</TabScrollMarker>;
    body = waited.current ? (
      <Reveal style={styles.screen}>{marked}</Reveal>
    ) : (
      marked
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      {header}
      <SafeAreaView edges={["left", "right"]} style={styles.screen}>
        {body}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingTop: 12, paddingBottom: 32, gap: 32 },
  section: { gap: 14 },
  error: { paddingHorizontal: space.gutter },
  list: { paddingHorizontal: space.gutter },
});

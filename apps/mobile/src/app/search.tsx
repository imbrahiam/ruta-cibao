import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import { ChevronRight, Footprints, Plus, Search } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import {
  categoriesOf,
  type EcoRoute,
  type PlaceFeature,
  placeFeatureFromDetail,
  useMapRoutes,
  useMunicipalityNames,
  usePlaceCollection,
} from "@/features/map/data";
import { filterMap, focusOnMap } from "@/features/map/focus";
import { isNetworkError } from "@/features/offline/fallback";
import { SavedCopyNotice } from "@/features/offline/saved-copy-notice";
import { offlineSearch } from "@/features/offline/store";
import { useHiddenTargets } from "@/features/safety/hidden-targets";
import { Button } from "@/ui/button";
import { CategoryBadge, GlyphDisc } from "@/ui/category-badge";
import { Facts, townFact } from "@/ui/facts";
import { Field } from "@/ui/field";
import { Icon } from "@/ui/icon";
import { PlaceThumb } from "@/ui/place-thumb";
import { PressableScale } from "@/ui/pressable";
import { SheetHeader } from "@/ui/sheet-header";
import { ErrorStateView, Skeleton } from "@/ui/states";
import { Card } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { PIN_TONES, radius, space, TOUCH, useTheme } from "@/ui/theme";

function fold(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("es");
}

function placeRank(
  place: PlaceFeature,
  needle: string,
  towns: ReadonlyMap<string, string>,
) {
  const { name, categoryName, municipality } = place.properties;
  const title = fold(name);
  if (
    title.startsWith(needle) ||
    title.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(needle))
  )
    return 0;
  if (title.includes(needle)) return 1;
  if (
    fold(categoryName).includes(needle) ||
    fold(towns.get(municipality) ?? "").includes(needle)
  )
    return 2;
  return 3;
}

type Row =
  | { title: "map.routes" | "search.places" }
  | { place: PlaceFeature }
  | { route: EcoRoute };
const EMPTY = [] as const;

export default function SearchScreen() {
  const t = useTranslations();
  const { colors } = useTheme();
  const [query, setQuery] = useState("");
  const places = usePlaceCollection();
  const routes = useMapRoutes();
  const towns = useMunicipalityNames();
  const hidden = useHiddenTargets();
  const needle = fold(query.trim());
  const savedSearch = useQuery({
    queryKey: ["offline", "search", query.trim()],
    networkMode: "always",
    queryFn: () => offlineSearch(query.trim()),
    enabled: Boolean(needle && places.data?.savedCopyAt),
  });
  const allRoutes = routes.data ?? EMPTY;
  const categories = useMemo(() => categoriesOf(places.data), [places.data]);
  const rows = useMemo(() => {
    if (!needle) return [];
    const matches = new Map<string, { place: PlaceFeature; rank: number }>();
    for (const place of places.data?.features ?? []) {
      const rank = placeRank(place, needle, towns);
      if (rank < 3) matches.set(place.properties.id, { place, rank });
    }
    for (const saved of (places.data?.savedCopyAt
      ? savedSearch.data
      : undefined) ?? []) {
      if (hidden.places.has(saved.slug) || matches.has(saved.id)) continue;
      const place = placeFeatureFromDetail({ ...saved, photos: [] });
      matches.set(saved.id, { place, rank: placeRank(place, needle, towns) });
    }
    const routeRows = allRoutes
      .filter((route) =>
        fold(`${route.name} ${route.municipalityName}`).includes(needle),
      )
      .sort((a, b) => a.name.localeCompare(b.name, "es"));
    const placeRows = [...matches.values()].sort(
      (a, b) =>
        a.rank - b.rank ||
        a.place.properties.name.localeCompare(b.place.properties.name, "es"),
    );
    const items: Row[] = [];
    if (routeRows.length)
      items.push(
        { title: "map.routes" },
        ...routeRows.map((route) => ({ route })),
      );
    if (placeRows.length)
      items.push(
        { title: "search.places" },
        ...placeRows.map(({ place }) => ({ place })),
      );
    return items;
  }, [needle, places.data, savedSearch.data, allRoutes, towns, hidden.places]);

  const close = () => {
    Keyboard.dismiss();
    router.back();
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.header}>
        <SheetHeader title={t("search.title")} onClose={close} />
        <Field
          label={t("map.searchLabel")}
          placeholder={t("search.placeholder")}
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          value={query}
          onChangeText={setQuery}
        />
      </View>
      <FlashList
        data={rows}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        keyExtractor={(row) =>
          "title" in row
            ? row.title
            : "route" in row
              ? `route-${row.route.id}`
              : `place-${row.place.properties.id}`
        }
        ListHeaderComponent={
          <View style={styles.gridHeader}>
            <SavedCopyNotice date={places.data?.savedCopyAt} />
            {!needle && (allRoutes.length > 0 || categories.length > 0) ? (
              <View style={styles.grid}>
                {allRoutes.length > 0 ? (
                  <View style={styles.tile}>
                    <Card
                      style={styles.tileContent}
                      accessibilityLabel={t("map.routes")}
                      onPress={() => {
                        filterMap({ kind: "routes" });
                        close();
                      }}
                    >
                      <GlyphDisc icon={Footprints} tone={PIN_TONES.trail} />
                      <Text variant="headline">{t("map.routes")}</Text>
                      <Text variant="callout" tone="secondary">
                        {t("map.routesCount", { count: allRoutes.length })}
                      </Text>
                    </Card>
                  </View>
                ) : null}
                {categories.map((category) => (
                  <View key={category.id} style={styles.tile}>
                    <Card
                      style={styles.tileContent}
                      accessibilityLabel={category.name}
                      onPress={() => {
                        filterMap({ kind: "category", ref: category.id });
                        close();
                      }}
                    >
                      <CategoryBadge
                        icon={category.icon}
                        color={category.color}
                      />
                      <Text variant="headline">{category.name}</Text>
                      <Text variant="callout" tone="secondary">
                        {t("explore.placesCount", { count: category.count })}
                      </Text>
                    </Card>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          !needle &&
          (allRoutes.length || categories.length) ? null : places.isPending ? (
            <Skeleton height={80} rounded={radius.card} />
          ) : places.isError && !places.data && !allRoutes.length ? (
            <ErrorStateView
              offline={isNetworkError(places.error)}
              onRetry={() => void places.refetch()}
            />
          ) : savedSearch.isFetching ? (
            <Skeleton height={80} rounded={radius.card} />
          ) : (
            <View style={styles.empty}>
              <GlyphDisc icon={Search} size={56} />
              <Text variant="title3" align="center">
                {t("search.emptyTitle")}
              </Text>
              <Text tone="secondary" align="center">
                {t("search.emptyBody")}
              </Text>
              <Button
                label={t("contributions.examplePlaceTitle")}
                icon={Plus}
                onPress={() => {
                  Keyboard.dismiss();
                  router.dismissTo("/contributions");
                }}
              />
            </View>
          )
        }
        renderItem={({ item }) => {
          if ("title" in item)
            return (
              <Text
                variant="headline"
                accessibilityRole="header"
                style={styles.section}
              >
                {t(item.title)}
              </Text>
            );
          const place = "place" in item ? item.place.properties : null;
          const route = "route" in item ? item.route : null;
          const name = place?.name ?? route?.name ?? "";
          const town = place
            ? towns.get(place.municipality)
            : route?.municipalityName;
          return (
            <PressableScale
              onPress={() => {
                if (place) focusOnMap("place", place.slug);
                if (route) focusOnMap("route", route.id);
                close();
              }}
              accessibilityRole="button"
              accessibilityLabel={name}
              style={styles.row}
            >
              {place ? (
                <PlaceThumb
                  thumbnailUrl={place.thumbnailUrl ?? place.thumb}
                  source={place.thumbnailSource}
                  icon={place.icon}
                  color={place.color}
                  size={44}
                />
              ) : (
                <GlyphDisc icon={Footprints} tone={PIN_TONES.trail} size={44} />
              )}
              <View style={styles.copy}>
                <Text variant="bodyStrong">{name}</Text>
                <Facts
                  facts={[
                    { text: place?.categoryName ?? route?.categoryName ?? "" },
                    town ? townFact(town) : null,
                  ]}
                />
              </View>
              <Icon as={ChevronRight} size={18} color="textTertiary" />
            </PressableScale>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { paddingHorizontal: space.md, paddingTop: space.md, gap: space.md },
  list: { paddingHorizontal: space.md, paddingBottom: space.xl },
  gridHeader: { paddingTop: space.md },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  tile: { flexBasis: "46%", flexGrow: 1 },
  tileContent: { gap: space.xs },
  section: { marginTop: space.md, marginBottom: space.xs },
  row: {
    minHeight: TOUCH,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.sm,
  },
  copy: { flex: 1, gap: space.xs },
  empty: { alignItems: "center", gap: space.sm, paddingVertical: space.xl },
});

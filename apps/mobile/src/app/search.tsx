import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import { ChevronRight, Footprints, Plus, Search, X } from "lucide-react-native";
import { useMemo, useRef, useState } from "react";
import {
  Keyboard,
  StyleSheet,
  TextInput,
  type TextInputInstance,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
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
import { PillButton } from "@/ui/button";
import { GlyphDisc } from "@/ui/category-badge";
import { Icon } from "@/ui/icon";
import { ActivityRow, GroupHeader } from "@/ui/list";
import { PlaceThumb } from "@/ui/place-thumb";
import { ErrorStateView, Skeleton, StateView } from "@/ui/states";
import { IconButton } from "@/ui/surfaces";
import { Chip } from "@/ui/tags";
import { Text } from "@/ui/text";
import { PIN_TONES, radius, space, TOUCH, type, useTheme } from "@/ui/theme";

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
let recents: string[] = [];

export default function SearchScreen() {
  const t = useTranslations();
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const input = useRef<TextInputInstance>(null);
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

  const rememberQuery = () => {
    const term = query.trim();
    if (term)
      recents = [
        term,
        ...recents.filter((item) => fold(item) !== needle),
      ].slice(0, 5);
  };
  const pending =
    places.isPending || routes.isPending || savedSearch.isFetching;
  const failed = [places, routes].find(
    (source) => source.isError && !source.data,
  );
  const hasSuggestions = Boolean(allRoutes.length || categories.length);

  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      <Stack.Screen
        options={{
          headerShown: false,
          sheetCornerRadius: radius.panel,
          statusBarStyle: scheme === "dark" ? "light" : "dark",
        }}
      />
      <View
        style={[
          styles.header,
          {
            paddingLeft: insets.left + space.gutter,
            paddingRight: insets.right + space.gutter,
          },
        ]}
      >
        <IconButton
          icon={X}
          label={t("common.close")}
          onPress={close}
          variant="floating"
          size={TOUCH}
        />
        <View style={[styles.field, { backgroundColor: colors.paper3 }]}>
          <Icon as={Search} size={18} color="textSecondary" />
          <TextInput
            ref={input}
            accessibilityLabel={t("map.searchLabel")}
            placeholder={t("map.searchPlaceholder")}
            placeholderTextColor={colors.textTertiary}
            selectionColor={colors.fieldFocus}
            autoFocus
            autoCorrect={false}
            returnKeyType="search"
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={rememberQuery}
            style={[type.body, styles.input, { color: colors.text }]}
          />
          {query ? (
            <IconButton
              icon={X}
              label={t("search.clear")}
              onPress={() => {
                setQuery("");
                input.current?.focus();
              }}
              size={TOUCH}
            />
          ) : null}
        </View>
      </View>
      <FlashList
        data={rows}
        contentContainerStyle={[
          styles.list,
          {
            paddingLeft: insets.left + space.gutter,
            paddingRight: insets.right + space.gutter,
            paddingBottom: insets.bottom + space.lg,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        getItemType={(row) => ("title" in row ? "header" : "result")}
        keyExtractor={(row) =>
          "title" in row
            ? row.title
            : "route" in row
              ? `route-${row.route.id}`
              : `place-${row.place.properties.id}`
        }
        ListHeaderComponent={
          <>
            <SavedCopyNotice date={places.data?.savedCopyAt} />
            {!needle ? (
              <>
                <Text tone="secondary" align="center" style={styles.prompt}>
                  {t("search.prompt")}
                </Text>
                {recents.length ? (
                  <>
                    <GroupHeader title={t("search.recent")} first />
                    <View style={styles.chips}>
                      {recents.map((term) => (
                        <Chip
                          key={term}
                          label={term}
                          icon={Search}
                          onPress={() => setQuery(term)}
                        />
                      ))}
                    </View>
                  </>
                ) : null}
                {hasSuggestions ? (
                  <>
                    <GroupHeader
                      title={t("map.filterPlaces")}
                      first={!recents.length}
                    />
                    <View style={styles.chips}>
                      {allRoutes.length ? (
                        <Chip
                          label={t("map.routes")}
                          icon={Footprints}
                          iconColor={PIN_TONES.trail}
                          count={allRoutes.length}
                          onPress={() => {
                            filterMap({ kind: "routes" });
                            close();
                          }}
                        />
                      ) : null}
                      {categories.map((category) => (
                        <Chip
                          key={category.id}
                          label={category.name}
                          category={category}
                          count={category.count}
                          onPress={() => {
                            filterMap({ kind: "category", ref: category.id });
                            close();
                          }}
                        />
                      ))}
                    </View>
                  </>
                ) : null}
              </>
            ) : null}
          </>
        }
        ListEmptyComponent={
          pending ? (
            <View style={styles.skeletons}>
              {[0, 1, 2].map((key) => (
                <Skeleton key={key} height={64} rounded={radius.card} />
              ))}
            </View>
          ) : failed ? (
            <ErrorStateView
              offline={isNetworkError(failed.error)}
              onRetry={() => {
                if (places.isError) void places.refetch();
                if (routes.isError) void routes.refetch();
              }}
            />
          ) : needle ? (
            <View style={styles.empty}>
              <StateView
                icon={Search}
                title={t("search.emptyTitle")}
                body={t("search.emptyBody")}
              />
              <PillButton
                label={t("contributions.examplePlaceTitle")}
                icon={Plus}
                kind="quiet"
                fill={false}
                onPress={() => {
                  Keyboard.dismiss();
                  router.dismissTo("/contributions");
                }}
              />
            </View>
          ) : null
        }
        renderItem={({ item, index }) => {
          if ("title" in item)
            return <GroupHeader title={t(item.title)} first={index === 0} />;
          const place = "place" in item ? item.place.properties : null;
          const route = "route" in item ? item.route : null;
          const name = place?.name ?? route?.name ?? "";
          const town = place
            ? towns.get(place.municipality)
            : route?.municipalityName;
          const category = place?.categoryName ?? route?.categoryName;
          return (
            <ActivityRow
              title={name}
              meta={[category, town].filter(Boolean).join("\n")}
              leading={
                place ? (
                  <PlaceThumb
                    thumbnailUrl={place.thumbnailUrl ?? place.thumb}
                    source={place.thumbnailSource}
                    icon={place.icon}
                    color={place.color}
                    size={48}
                  />
                ) : (
                  <GlyphDisc
                    icon={Footprints}
                    tone={PIN_TONES.trail}
                    size={48}
                  />
                )
              }
              trailing={
                <Icon as={ChevronRight} size={18} color="textSecondary" />
              }
              onPress={() => {
                rememberQuery();
                if (place) focusOnMap("place", place.slug);
                if (route) focusOnMap("route", route.id);
                close();
              }}
            />
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingTop: space.md,
    gap: space.sm,
  },
  field: {
    flex: 1,
    minHeight: TOUCH,
    paddingStart: space.md,
    borderRadius: radius.pill,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  input: {
    flex: 1,
    paddingVertical: space.sm,
    paddingEnd: space.sm,
    minHeight: TOUCH,
  },
  list: { paddingTop: space.md },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  prompt: { paddingVertical: space.md },
  skeletons: { gap: space.sm },
  empty: { alignItems: "center", gap: space.sm },
});

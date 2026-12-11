import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { type ReactNode, useMemo, useRef, useState } from "react";
import {
  Keyboard,
  Pressable,
  StyleSheet,
  TextInput,
  type TextInputInstance,
  View,
} from "react-native";
import { useKeyboardState } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { useMemberAction } from "@/features/auth/session";
import { CategoryTile } from "@/features/discover/category-tile";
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
import { GroupHeader } from "@/ui/list";
import { PlaceThumb } from "@/ui/place-thumb";
import { ErrorStateView, Reveal, Skeleton, StateView } from "@/ui/states";
import { IconButton, NavButton } from "@/ui/surfaces";
import { Chip } from "@/ui/tags";
import { Text } from "@/ui/text";
import {
  floating,
  PIN_TONES,
  radius,
  space,
  type,
  useLargeText,
  useTheme,
} from "@/ui/theme";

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
/** A result row is 56 high: a 40 thumbnail, the name, one line of what and where. */
const RESULT_HEIGHT = 56;
const RESULT_IMAGE = 40;
/** The map's search capsule, which this field takes the place of. */
const FIELD_HEIGHT = 48;
const CLEAR_SIZE = 32;
let recents: string[] = [];

function ResultRow({
  title,
  meta,
  leading,
  onPress,
}: {
  title: string;
  meta: string;
  leading: ReactNode;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${meta}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.result,
        { backgroundColor: pressed ? colors.paper3 : "transparent" },
      ]}
    >
      {leading}
      <View style={styles.resultText}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {title}
        </Text>
        <Text variant="callout" tone="secondary" numberOfLines={1}>
          {meta}
        </Text>
      </View>
      <Icon name="chevronRight" size={18} color="textSecondary" />
    </Pressable>
  );
}

export default function SearchScreen() {
  const t = useTranslations();
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const asMember = useMemberAction();
  const large = useLargeText();
  const keyboard = useKeyboardState((state) =>
    state.isVisible ? state.height : 0,
  );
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

  // The keyboard leaves with the screen's fade, not before it.
  const close = () => router.back();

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
    <View
      style={[styles.screen, { backgroundColor: colors.page }]}
      onAccessibilityEscape={close}
    >
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + space.sm,
            paddingLeft: insets.left + space.gutter,
            paddingRight: insets.right + space.gutter,
          },
        ]}
      >
        <View
          style={[
            styles.field,
            floating(scheme),
            { backgroundColor: colors.card },
          ]}
        >
          <Icon name="search" size={20} color="textSecondary" />
          <TextInput
            ref={input}
            accessibilityLabel={t("map.searchLabel")}
            placeholder={t("map.searchPlaceholder")}
            // As the map capsule's placeholder, so the field reads as it.
            placeholderTextColor={colors.textSecondary}
            selectionColor={colors.fieldFocus}
            autoFocus
            autoCorrect={false}
            returnKeyType="search"
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={rememberQuery}
            style={[type.lead, styles.input, { color: colors.text }]}
          />
          {query ? (
            <IconButton
              icon="close"
              label={t("search.clear")}
              onPress={() => {
                setQuery("");
                input.current?.focus();
              }}
              size={CLEAR_SIZE}
            />
          ) : null}
        </View>
        <NavButton
          icon="close"
          label={t("common.close")}
          onPress={close}
          size={FIELD_HEIGHT}
        />
      </View>
      <Reveal key={needle ? "results" : "suggestions"} style={styles.screen}>
        <FlashList
          data={rows}
          contentContainerStyle={[
            styles.list,
            {
              paddingLeft: insets.left + space.gutter,
              paddingRight: insets.right + space.gutter,
              paddingBottom:
                keyboard > 0 ? keyboard + space.md : insets.bottom + space.lg,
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
                  <Text tone="secondary" style={styles.prompt}>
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
                            icon="search"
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
                      <View style={styles.grid}>
                        {allRoutes.length ? (
                          <View style={large ? styles.cellFull : styles.cell}>
                            <CategoryTile
                              layout="row"
                              category={{
                                name: t("map.routes"),
                                icon: "trail",
                              }}
                              badge={
                                <GlyphDisc
                                  icon="trail"
                                  tone={PIN_TONES.trail}
                                  size={36}
                                />
                              }
                              count={allRoutes.length}
                              onPress={() => {
                                filterMap({ kind: "routes" });
                                close();
                              }}
                            />
                          </View>
                        ) : null}
                        {categories.map((category) => (
                          <View
                            key={category.id}
                            style={large ? styles.cellFull : styles.cell}
                          >
                            <CategoryTile
                              layout="row"
                              category={category}
                              count={category.count}
                              onPress={() => {
                                filterMap({
                                  kind: "category",
                                  ref: category.id,
                                });
                                close();
                              }}
                            />
                          </View>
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
                  icon="search"
                  title={t("search.emptyTitle")}
                  body={t("search.emptyBody")}
                />
                <PillButton
                  label={t("contributions.examplePlaceTitle")}
                  icon="plus"
                  kind="quiet"
                  fill={false}
                  onPress={() => {
                    Keyboard.dismiss();
                    const name = query.trim();
                    asMember(() =>
                      router.replace({
                        pathname: "/contribute/place",
                        params: { name },
                      }),
                    );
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
            const meta = [
              category && town
                ? t("discover.placeMeta", { category, town })
                : (category ?? town),
            ]
              .filter(Boolean)
              .join("");
            return (
              <ResultRow
                title={name}
                meta={meta}
                leading={
                  place ? (
                    <PlaceThumb
                      thumbnailUrl={place.thumbnailUrl ?? place.thumb}
                      source={place.thumbnailSource}
                      icon={place.icon}
                      color={place.color}
                      size={RESULT_IMAGE}
                    />
                  ) : (
                    <GlyphDisc
                      icon="trail"
                      tone={PIN_TONES.trail}
                      size={RESULT_IMAGE}
                    />
                  )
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
      </Reveal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  field: {
    flex: 1,
    height: FIELD_HEIGHT,
    paddingStart: space.md,
    paddingEnd: space.sm,
    borderRadius: radius.pill,
    borderCurve: "continuous",
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  input: { flex: 1, height: FIELD_HEIGHT, paddingVertical: 0 },
  list: { paddingTop: space.md },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  prompt: { paddingVertical: space.md },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  cell: { width: "48%" },
  cellFull: { width: "100%" },
  result: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md - 4,
    height: RESULT_HEIGHT,
    borderRadius: radius.option,
  },
  resultText: { flex: 1 },
  skeletons: { gap: space.sm },
  empty: { alignItems: "center", gap: space.sm },
});

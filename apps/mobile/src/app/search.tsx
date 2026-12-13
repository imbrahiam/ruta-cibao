import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  Keyboard,
  StyleSheet,
  TextInput,
  type TextInputInstance,
  View,
} from "react-native";
import { useKeyboardState } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFormatter, useTranslations } from "use-intl";
import { useMemberAction } from "@/features/auth/session";
import {
  categoriesOf,
  type EcoRoute,
  type PlaceFeature,
  placeFeatureFromDetail,
  placePoint,
  useMapRoutes,
  useMunicipalityNames,
  usePlaceCollection,
} from "@/features/map/data";
import { filterMap, focusOnMap } from "@/features/map/focus";
import {
  lastKnownProvincePoint,
  useLocationGrant,
} from "@/features/map/use-location-permission";
import { isNetworkError } from "@/features/offline/fallback";
import { SavedCopyNotice } from "@/features/offline/saved-copy-notice";
import { offlineSearch } from "@/features/offline/store";
import { useHiddenTargets } from "@/features/safety/hidden-targets";
import { queryState } from "@/lib/query";
import { PillButton } from "@/ui/button";
import { CardSlice } from "@/ui/card-slice";
import { CategoryBadge } from "@/ui/category-badge";
import { type Fact, townFact } from "@/ui/facts";
import { clearOfCaret } from "@/ui/field";
import { categoryIcon, Icon } from "@/ui/icon";
import { ACTIVITY_LEAD, ActivityRow, GroupHeader, RowGroup } from "@/ui/list";
import { PlaceThumb } from "@/ui/place-thumb";
import { RowsSkeleton } from "@/ui/rows-skeleton";
import { ErrorStateView, Reveal, StateView } from "@/ui/states";
import { GlassGroup, GlassSurface, IconButton, NavButton } from "@/ui/surfaces";
import { Chip } from "@/ui/tags";
import { Text } from "@/ui/text";
import { CONTROL_CAP, PIN_TONES, space, type, useTheme } from "@/ui/theme";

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

/** A result's place in its section's card, for the slice it is drawn as. */
type Slice = { index: number; count: number };
type Row =
  | { title: "map.routes" | "search.places" }
  | { place: PlaceFeature; slice: Slice }
  | { route: EcoRoute; slice: Slice };
const EMPTY = [] as const;

/** The map's search capsule, which this field takes the place of. */
const FIELD_HEIGHT = 48;
const CLEAR_SIZE = 32;
/** The last searches this session, newest first. */
let recents: string[] = [];

/** Metres between two points, for the "a 300 m" on look-alike results. */
function metersBetween(
  a: { lng: number; lat: number },
  b: { lng: number; lat: number },
) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

function ResultRow({
  title,
  facts,
  leading,
  slice,
  onPress,
  testID,
}: {
  title: string;
  facts: readonly Fact[];
  leading: ReactNode;
  slice: Slice;
  onPress: () => void;
  testID: string;
}) {
  return (
    <CardSlice index={slice.index} count={slice.count}>
      <ActivityRow
        inset
        testID={testID}
        title={title}
        facts={facts}
        leading={leading}
        onPress={onPress}
        trailing={<Icon name="chevronRight" size={18} color="textTertiary" />}
      />
    </CardSlice>
  );
}

export default function SearchScreen() {
  const t = useTranslations();
  const format = useFormatter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const asMember = useMemberAction();
  const keyboard = useKeyboardState((state) =>
    state.isVisible ? state.height : 0,
  );
  const input = useRef<TextInputInstance>(null);
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState(recents);
  const places = usePlaceCollection();
  const routes = useMapRoutes();
  const towns = useMunicipalityNames();
  const hidden = useHiddenTargets();
  const needle = fold(query.trim());
  const located = useLocationGrant();
  const [here, setHere] = useState<{ lng: number; lat: number } | null>(null);
  useEffect(() => {
    if (!located) return;
    void lastKnownProvincePoint()
      .then(setHere)
      .catch(() => undefined); // expected: no fix yet; rows keep their kind and town.
  }, [located]);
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
        ...routeRows.map((route, index) => ({
          route,
          slice: { index, count: routeRows.length },
        })),
      );
    if (placeRows.length)
      items.push(
        { title: "search.places" },
        ...placeRows.map(({ place }, index) => ({
          place,
          slice: { index, count: placeRows.length },
        })),
      );
    return items;
  }, [needle, places.data, savedSearch.data, allRoutes, towns, hidden.places]);

  // Two results with one name say where each is instead of the same line.
  const sameName = useMemo(() => {
    const seen = new Map<string, number>();
    for (const row of rows) {
      const name =
        "place" in row
          ? row.place.properties.name
          : "route" in row
            ? row.route.name
            : null;
      if (name) seen.set(fold(name), (seen.get(fold(name)) ?? 0) + 1);
    }
    return new Set([...seen].filter(([, n]) => n > 1).map(([name]) => name));
  }, [rows]);

  // The keyboard leaves with the screen's fade, not before it.
  const close = () => router.back();

  const rememberQuery = () => {
    const term = query.trim();
    if (!term) return;
    recents = [term, ...recents.filter((item) => fold(item) !== needle)].slice(
      0,
      5,
    );
    setRecent(recents);
  };
  const clearRecents = () => {
    recents = [];
    setRecent([]);
  };
  const sources = [
    { source: places, state: queryState(places) },
    { source: routes, state: queryState(routes) },
  ];
  const pending =
    sources.some(({ state }) => state === "loading") || savedSearch.isFetching;
  const resultCount = rows.filter((row) => !("title" in row)).length;
  // Offline with nothing kept the sources wait for the network: say so.
  const failed = sources.find(
    ({ state }) => state === "error" || state === "offline",
  );
  const hasSuggestions = Boolean(allRoutes.length || categories.length);

  return (
    <View
      style={[styles.screen, { backgroundColor: colors.page }]}
      onAccessibilityEscape={close}
    >
      {/* The same glass capsule and round button as the map's search row. */}
      <GlassGroup
        style={[
          styles.header,
          {
            paddingTop: insets.top + space.sm,
            paddingLeft: insets.left + space.gutter,
            paddingRight: insets.right + space.gutter,
          },
        ]}
      >
        <GlassSurface shape="capsule" style={styles.field}>
          <Icon name="search" size={20} color="textSecondary" />
          <TextInput
            ref={input}
            testID="search-field"
            accessibilityLabel={t("map.searchLabel")}
            placeholder={clearOfCaret(t("map.searchPlaceholder"))}
            // As the map capsule's placeholder, so the field reads as it.
            placeholderTextColor={colors.textSecondary}
            selectionColor={colors.fieldFocus}
            autoFocus
            autoCorrect={false}
            returnKeyType="search"
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={rememberQuery}
            maxFontSizeMultiplier={CONTROL_CAP}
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
        </GlassSurface>
        <NavButton
          icon="close"
          label={t("common.close")}
          onPress={close}
          size={FIELD_HEIGHT}
        />
      </GlassGroup>
      <Reveal style={styles.screen}>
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
              {needle && resultCount > 0 && !pending ? (
                // Read out when the number changes, so a screen reader hears the outcome.
                <Text
                  variant="callout"
                  tone="secondary"
                  accessibilityLiveRegion="polite"
                  style={styles.count}
                >
                  {t("search.results", { count: resultCount })}
                </Text>
              ) : null}
              {!needle ? (
                <>
                  <Text
                    variant="callout"
                    tone="secondary"
                    style={styles.prompt}
                  >
                    {t("search.prompt")}
                  </Text>
                  {recent.length ? (
                    <>
                      <GroupHeader
                        title={t("search.recent")}
                        first
                        trailing={
                          <PillButton
                            label={t("common.clear")}
                            icon="trash"
                            kind="quiet"
                            compact
                            fill={false}
                            onPress={clearRecents}
                            testID="search-recent-clear"
                          />
                        }
                      />
                      <View style={styles.chips}>
                        {recent.map((term) => (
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
                      <RowGroup>
                        {allRoutes.length ? (
                          <ActivityRow
                            testID="search-suggest-routes"
                            title={t("map.routes")}
                            meta={t("map.routesCount", {
                              count: allRoutes.length,
                            })}
                            leading={
                              <CategoryBadge
                                icon={null}
                                glyph="trail"
                                color={PIN_TONES.trail}
                                size={ACTIVITY_LEAD}
                              />
                            }
                            onPress={() => {
                              filterMap({ kind: "routes" });
                              close();
                            }}
                          />
                        ) : null}
                        {categories.map((category) => (
                          <ActivityRow
                            key={category.id}
                            testID={`search-suggest-${category.id}`}
                            title={category.name}
                            meta={t("discover.count", {
                              count: category.count,
                            })}
                            leading={
                              <CategoryBadge
                                icon={category.icon}
                                color={category.color}
                                size={ACTIVITY_LEAD}
                              />
                            }
                            onPress={() => {
                              filterMap({
                                kind: "category",
                                ref: category.id,
                              });
                              close();
                            }}
                          />
                        ))}
                      </RowGroup>
                    </>
                  ) : null}
                </>
              ) : null}
            </>
          }
          ListEmptyComponent={
            needle && pending ? (
              <RowsSkeleton rows={3} lead={ACTIVITY_LEAD} />
            ) : failed ? (
              <ErrorStateView
                layout="inline"
                offline={
                  failed.state === "offline" ||
                  isNetworkError(failed.source.error)
                }
                // Offline (paused) sources retry too, not only failed ones.
                onRetry={() => {
                  for (const { source, state } of sources)
                    if (state === "error" || state === "offline")
                      void source.refetch();
                }}
              />
            ) : needle ? (
              <StateView
                icon="search"
                title={t("search.emptyTitle")}
                body={t("search.emptyBody")}
                action={{
                  label: t("contributions.examplePlaceTitle"),
                  icon: "plus",
                  onPress: () => {
                    Keyboard.dismiss();
                    const name = query.trim();
                    asMember(() =>
                      router.replace({
                        pathname: "/contribute/place",
                        params: { name },
                      }),
                    );
                  },
                }}
              />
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
            const facts: Fact[] = [];
            if (category)
              facts.push({
                text: category,
                icon: place ? categoryIcon(place.icon) : "trail",
              });
            if (town) facts.push(townFact(town));
            const apart: Fact[] = [];
            if ("place" in item && sameName.has(fold(name))) {
              // Look-alike names read apart by their street and distance.
              const meters = here
                ? metersBetween(here, placePoint(item.place))
                : null;
              const distance =
                meters === null
                  ? null
                  : meters < 1000
                    ? t("place.meters", { value: Math.round(meters / 10) * 10 })
                    : t("place.kilometers", {
                        value: format.number(meters / 1000, {
                          maximumFractionDigits: 1,
                        }),
                      });
              const street = place?.street;
              if (street) apart.push({ text: street });
              if (distance) apart.push({ text: distance, icon: "distance" });
            }
            return (
              <ResultRow
                slice={item.slice}
                testID={
                  place
                    ? `search-result-${place.slug}`
                    : `search-result-${route?.id}`
                }
                title={name}
                facts={apart.length ? apart : facts}
                leading={
                  place ? (
                    <PlaceThumb
                      thumbnailUrl={place.thumbnailUrl ?? place.thumb}
                      source={place.thumbnailSource}
                      icon={place.icon}
                      color={place.color}
                      size={ACTIVITY_LEAD}
                    />
                  ) : (
                    <CategoryBadge
                      icon={null}
                      glyph="trail"
                      color={PIN_TONES.trail}
                      size={ACTIVITY_LEAD}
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
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  input: { flex: 1, height: FIELD_HEIGHT, paddingVertical: 0 },
  list: { paddingTop: space.md },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  prompt: { paddingVertical: space.md },
  count: { paddingBottom: space.sm },
});

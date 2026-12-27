import { useQuery } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import type { ReactNode } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { isNetworkError } from "@/features/offline/fallback";
import { orpc } from "@/lib/api";
import { queryState } from "@/lib/query";
import { DetailClose, leaveDetail } from "@/ui/detail-chrome";
import { townFact } from "@/ui/facts";
import { categoryIcon, Icon } from "@/ui/icon";
import {
  ACTIVITY_LEAD,
  ActivityRow,
  GroupHeader,
  ROW_GAP,
  RowGroup,
} from "@/ui/list";
import {
  ErrorStateView,
  Reveal,
  Skeleton,
  SkeletonLine,
  StateView,
} from "@/ui/states";
import { Chip, StatusTag } from "@/ui/tags";
import { radius, space, useTheme } from "@/ui/theme";
import { type DiscoverPlace, useCategoryPlaces } from "./data";
import { PlacePicture } from "./place-picture";

const SLOTS = ["a", "b", "c", "d", "e", "f"] as const;

/** A place of the category: its picture, its name and, when the towns are not the groups, its town. */
function PlaceRow({
  place,
  showTown,
}: {
  place: DiscoverPlace;
  showTown: boolean;
}) {
  return (
    <ActivityRow
      title={place.name}
      facts={showTown ? [townFact(place.municipalityName)] : undefined}
      accessibilityLabel={`${place.name}, ${place.municipalityName}`}
      testID={`category-place-${place.slug}`}
      onPress={() =>
        router.push({
          pathname: "/place/[slug]",
          params: { slug: place.slug },
        })
      }
      leading={
        <View style={styles.image} accessibilityElementsHidden>
          <PlacePicture place={place} />
        </View>
      }
      trailing={<Icon name="chevronRight" size={18} color="textTertiary" />}
    />
  );
}

function RowsSkeleton() {
  return (
    <View accessibilityState={{ busy: true }}>
      <View style={styles.skeletonHeader}>
        <SkeletonLine width={140} lineHeight={28} barHeight={18} />
      </View>
      <RowGroup>
        {SLOTS.map((slot) => (
          <View key={slot} style={styles.skeleton}>
            <Skeleton
              width={ACTIVITY_LEAD}
              height={ACTIVITY_LEAD}
              rounded={radius.field}
            />
            <View style={styles.copy}>
              <SkeletonLine width={158} />
              <SkeletonLine width={96} lineHeight={20} />
            </View>
          </View>
        ))}
      </RowGroup>
    </View>
  );
}

/** The places grouped by town, in the order the first of each appears. */
function byTown(places: DiscoverPlace[]) {
  const groups = new Map<string, DiscoverPlace[]>();
  for (const place of places) {
    const list = groups.get(place.municipalityName) ?? [];
    list.push(place);
    groups.set(place.municipalityName, list);
  }
  return [...groups];
}

/** Every place of one kind, as rows grouped by town. Tapping one opens its page. */
export function CategoryScreen({
  categoryId,
  municipalityId,
  title,
}: {
  categoryId: string;
  municipalityId: string | null;
  /** The kind's name as the page that opened this one knew it, for the title before the list of kinds is here. */
  title?: string;
}) {
  const t = useTranslations("discover");
  const tc = useTranslations("common");
  const format = useFormatter();
  const { colors } = useTheme();
  const categories = useQuery(orpc.places.categories.queryOptions());
  const category = categories.data?.find((item) => item.id === categoryId);
  const towns = useQuery({
    ...orpc.municipalities.list.queryOptions(),
    enabled: Boolean(municipalityId),
  });
  const town = towns.data?.find((item) => item.id === municipalityId);
  const clearTown = () => router.setParams({ municipality: undefined });
  const places = useCategoryPlaces(categoryId, municipalityId);

  const state = queryState(places, (data) => data.length === 0);

  let body: ReactNode;
  if (categories.isSuccess && !category) {
    // An address that names no kind of place: a way out, not an empty list.
    body = (
      <StateView
        icon="layoutGrid"
        title={t("missingCategory")}
        action={{
          label: tc("back"),
          icon: "chevronLeft",
          onPress: () => leaveDetail("/discover"),
        }}
      />
    );
  } else if (state === "loading") {
    body = <RowsSkeleton />;
  } else if (state === "error" || state === "offline" || !places.data) {
    body = (
      <ErrorStateView
        layout="inline"
        offline={state === "offline" || isNetworkError(places.error)}
        onRetry={() => void places.refetch()}
      />
    );
  } else if (state === "empty") {
    body = (
      <StateView
        icon={categoryIcon(category?.icon)}
        title={t("empty")}
        body={t("emptyBody")}
        action={
          municipalityId
            ? {
                label: tc("allMunicipalities"),
                icon: "building",
                onPress: clearTown,
              }
            : undefined
        }
      />
    );
  } else {
    const groups = byTown(places.data);
    const one = groups.length === 1;
    body = (
      <Reveal>
        {groups.map(([town, list], index) => (
          <View key={town}>
            <GroupHeader
              title={one ? t("count", { count: list.length }) : town}
              first={index === 0}
              icon={one ? undefined : "building"}
              trailing={
                one ? undefined : (
                  <StatusTag label={format.number(list.length)} />
                )
              }
            />
            <RowGroup>
              {list.map((place) => (
                <PlaceRow key={place.id} place={place} showTown={one} />
              ))}
            </RowGroup>
          </View>
        ))}
      </Reveal>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: category?.name ?? title ?? "" }} />
      <DetailClose fallback="/discover" />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.page }}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={places.isRefetching}
            onRefresh={() => void places.refetch()}
            tintColor={colors.accentInk}
          />
        }
      >
        {town ? (
          // The town carried over from Descubrir, so the list says it is filtered.
          <View style={styles.filter}>
            <Chip
              label={town.name}
              icon="building"
              selected
              onPress={clearTown}
              testID="category-town"
            />
          </View>
        ) : null}
        {body}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: space.gutter,
    paddingBottom: space.xl,
    flexGrow: 1,
  },
  image: {
    width: ACTIVITY_LEAD,
    height: ACTIVITY_LEAD,
    borderRadius: radius.field,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  skeleton: {
    flexDirection: "row",
    alignItems: "center",
    gap: ROW_GAP,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
  },
  copy: { flex: 1 },
  filter: { flexDirection: "row", paddingTop: space.sm },
  /** Where the first group's title will be: 8 above, 12 below, like `GroupHeader`. */
  skeletonHeader: { paddingTop: space.sm, paddingBottom: 12 },
});

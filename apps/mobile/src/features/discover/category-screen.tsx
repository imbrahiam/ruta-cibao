import { useQuery } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { isNetworkError } from "@/features/offline/fallback";
import { orpc } from "@/lib/api";
import { categoryIcon } from "@/ui/icon";
import { ActivityRow, GroupHeader } from "@/ui/list";
import { ErrorStateView, Skeleton, SkeletonLine, StateView } from "@/ui/states";
import { space, useTheme } from "@/ui/theme";
import { type DiscoverPlace, useCategoryPlaces } from "./data";
import { PlacePicture } from "./place-picture";

const SLOTS = ["a", "b", "c", "d", "e", "f"] as const;

const IMAGE = 56;

/** A place of the category: the kind is the screen's title, so the row says where. */
function PlaceRow({ place }: { place: DiscoverPlace }) {
  return (
    <ActivityRow
      title={place.name}
      meta={place.municipalityName}
      accessibilityLabel={`${place.name}, ${place.municipalityName}`}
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
    />
  );
}

function RowsSkeleton() {
  return (
    <View accessibilityState={{ busy: true }}>
      {SLOTS.map((slot) => (
        <View key={slot} style={styles.skeleton}>
          <Skeleton width={IMAGE} height={IMAGE} rounded={14} />
          <View style={styles.copy}>
            <SkeletonLine width={158} />
            <SkeletonLine width={108} lineHeight={17} barHeight={10} />
          </View>
        </View>
      ))}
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
}: {
  categoryId: string;
  municipalityId: string | null;
}) {
  const t = useTranslations("discover");
  const { colors } = useTheme();
  const categories = useQuery(orpc.places.categories.queryOptions());
  const category = categories.data?.find((item) => item.id === categoryId);
  const places = useCategoryPlaces(categoryId, municipalityId);

  let body: ReactNode;
  if (places.isPending) {
    body = <RowsSkeleton />;
  } else if (places.isError) {
    body = (
      <View style={styles.state}>
        <ErrorStateView
          offline={isNetworkError(places.error)}
          onRetry={() => void places.refetch()}
        />
      </View>
    );
  } else if (places.data.length === 0) {
    body = (
      <View style={styles.state}>
        <StateView
          icon={categoryIcon(category?.icon)}
          title={t("empty")}
          body={t("emptyBody")}
        />
      </View>
    );
  } else {
    const groups = byTown(places.data);
    body = groups.map(([town, list], index) => (
      <View key={town}>
        <GroupHeader
          title={
            groups.length === 1 ? t("count", { count: list.length }) : town
          }
          first={index === 0}
        />
        {list.map((place) => (
          <PlaceRow key={place.id} place={place} />
        ))}
      </View>
    ));
  }

  return (
    <>
      <Stack.Screen options={{ title: category?.name ?? "" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.page }}
        contentContainerStyle={styles.content}
      >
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
  state: { height: 300 },
  image: {
    width: IMAGE,
    height: IMAGE,
    borderRadius: 14,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  skeleton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: space.md,
  },
  copy: { flex: 1, gap: 4 },
});

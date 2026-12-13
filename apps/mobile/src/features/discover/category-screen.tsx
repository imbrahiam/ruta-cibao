import { useQuery } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { isNetworkError } from "@/features/offline/fallback";
import { orpc } from "@/lib/api";
import { categoryIcon } from "@/ui/icon";
import { GroupHeader } from "@/ui/list";
import { ErrorStateView, Skeleton, SkeletonLine, StateView } from "@/ui/states";
import { Text } from "@/ui/text";
import { CONTROL_CAP, radius, space, useTheme } from "@/ui/theme";
import { type DiscoverPlace, useCategoryPlaces } from "./data";
import { PlacePicture } from "./place-picture";

const SLOTS = ["a", "b", "c", "d", "e", "f"] as const;

/** A row is 56 high; its thumbnail and icon tile are both 44 at one radius. */
const IMAGE = 44;
const ROW = 56;

/** A place of the category on one line: the kind is the title and the town the group, so the row says only who. */
function PlaceRow({ place }: { place: DiscoverPlace }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${place.name}, ${place.municipalityName}`}
      onPress={() =>
        router.push({
          pathname: "/place/[slug]",
          params: { slug: place.slug },
        })
      }
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? colors.paper3 : "transparent" },
      ]}
    >
      <View style={styles.image} accessibilityElementsHidden>
        <PlacePicture place={place} />
      </View>
      <Text variant="bodyStrong" numberOfLines={2} style={styles.name}>
        {place.name}
      </Text>
    </Pressable>
  );
}

function RowsSkeleton() {
  return (
    <View accessibilityState={{ busy: true }}>
      {SLOTS.map((slot) => (
        <View key={slot} style={styles.skeleton}>
          <Skeleton width={IMAGE} height={IMAGE} rounded={radius.field} />
          <View style={styles.copy}>
            <SkeletonLine width={158} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** A town's count, a soft chip right after its name. */
function CountChip({ count }: { count: number }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.count, { backgroundColor: colors.paper3 }]}>
      <Text
        variant="callout"
        weight="600"
        tone="secondary"
        tabular
        maxFontSizeMultiplier={CONTROL_CAP}
      >
        {count}
      </Text>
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

  // Offline with nothing cached the query waits (paused) instead of failing.
  const stalled = places.isPending && places.fetchStatus === "paused";

  let body: ReactNode;
  if (stalled || places.isError) {
    body = (
      <View style={styles.inlineError}>
        <ErrorStateView
          layout="inline"
          offline={stalled || isNetworkError(places.error)}
          onRetry={() => void places.refetch()}
        />
      </View>
    );
  } else if (places.isPending) {
    body = <RowsSkeleton />;
  } else if (places.data.length === 0) {
    body = (
      <StateView
        icon={categoryIcon(category?.icon)}
        title={t("empty")}
        body={t("emptyBody")}
      />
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
          trailing={
            groups.length > 1 ? <CountChip count={list.length} /> : undefined
          }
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
  inlineError: { marginHorizontal: -space.gutter },
  image: {
    width: IMAGE,
    height: IMAGE,
    borderRadius: radius.field,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: ROW,
    paddingVertical: space.xs,
    borderRadius: radius.option,
  },
  name: { flex: 1 },
  count: {
    minWidth: 28,
    minHeight: 28,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  skeleton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    height: ROW,
  },
  copy: { flex: 1 },
});

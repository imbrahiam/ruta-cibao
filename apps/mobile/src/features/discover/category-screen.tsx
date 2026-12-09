import { useQuery } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { isNetworkError } from "@/features/offline/fallback";
import { orpc } from "@/lib/api";
import { Facts, townFact } from "@/ui/facts";
import { categoryIcon, Icon } from "@/ui/icon";
import { PressableScale } from "@/ui/pressable";
import { ErrorStateView, Skeleton, SkeletonLine, StateView } from "@/ui/states";
import { Text } from "@/ui/text";
import {
  badgeColors,
  motion,
  pinTone,
  radius,
  space,
  useTheme,
} from "@/ui/theme";
import { type DiscoverPlace, useCategoryPlaces } from "./data";
import { openPlaceOnMap } from "./open-on-map";
import { PlacePicture } from "./place-picture";

const SLOTS = ["a", "b", "c", "d", "e", "f"] as const;

const IMAGE = 84;

/** The category and its glyph beside the place details. */
function KindChip({ place }: { place: DiscoverPlace }) {
  const { scheme } = useTheme();
  const look = badgeColors(pinTone(place.categoryColor), scheme);
  return (
    <View style={styles.kind}>
      <Icon
        as={categoryIcon(place.categoryIcon)}
        size={14}
        color={look.ink}
        strokeWidth={2.4}
      />
      <Text variant="label" tone="secondary" weight="600" numberOfLines={1}>
        {place.categoryName}
      </Text>
    </View>
  );
}

function PlaceRow({ place }: { place: DiscoverPlace }) {
  const t = useTranslations("discover");
  const { colors } = useTheme();
  return (
    <PressableScale
      onPress={() => openPlaceOnMap(place.slug)}
      scaleTo={motion.cardPressScale}
      accessibilityRole="button"
      accessibilityLabel={`${place.name}, ${place.categoryName}, ${place.municipalityName}`}
      accessibilityHint={t("openMap")}
      style={[
        styles.row,
        { backgroundColor: colors.card, borderColor: colors.line },
      ]}
    >
      <View
        style={[styles.image, { borderColor: colors.line }]}
        accessibilityElementsHidden
      >
        <PlacePicture place={place} />
      </View>
      <View style={styles.copy}>
        <Text variant="bodyStrong" numberOfLines={2}>
          {place.name}
        </Text>
        <KindChip place={place} />
        <Facts facts={[townFact(place.municipalityName)]} variant="caption" />
      </View>
      <Icon
        as={ChevronRight}
        size={18}
        color="textTertiary"
        strokeWidth={2.4}
      />
    </PressableScale>
  );
}

function RowsSkeleton() {
  const { colors } = useTheme();
  return (
    <View style={styles.list} accessibilityState={{ busy: true }}>
      {SLOTS.slice(0, 4).map((slot) => (
        <View
          key={slot}
          style={[styles.row, { backgroundColor: colors.paper2 }]}
        >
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

/** Every place of one kind, as a list of rows. Tapping one opens it on the map. */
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
    body = (
      <View style={styles.list}>
        <Text variant="callout" tone="tertiary">
          {t("count", { count: places.data.length })}
        </Text>
        {places.data.map((place) => (
          <PlaceRow key={place.id} place={place} />
        ))}
      </View>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: category?.name ?? "" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.background }}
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
    paddingVertical: 16,
    flexGrow: 1,
  },
  list: { gap: 12 },
  state: { height: 300 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 10,
    borderRadius: radius.card + 2,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
  },
  image: {
    width: IMAGE,
    height: IMAGE,
    borderRadius: 12,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  copy: { flex: 1, gap: 4 },
  kind: { flexDirection: "row", alignItems: "center", gap: 5 },
});

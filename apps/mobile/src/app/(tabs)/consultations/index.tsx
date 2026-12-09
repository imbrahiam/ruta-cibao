import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { MessageSquareText } from "lucide-react-native";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import {
  FEATURE_HEIGHT,
  FEATURE_WIDTH,
  FeatureCard,
} from "@/features/consultations/feature-card";
import {
  type FeedItem,
  useConsultationFeed,
} from "@/features/consultations/feed";
import { FeedRow } from "@/features/consultations/feed-row";
import {
  type ConsultationStatus,
  STATUSES,
} from "@/features/consultations/status";
import { useSupport } from "@/features/consultations/support";
import { isNetworkError } from "@/features/offline/fallback";
import { BrandHeader, HeaderFilters } from "@/ui/brand-header";
import { usePhotoViewer } from "@/ui/photo-viewer";
import { SectionHeader } from "@/ui/section-header";
import { ErrorStateView, Skeleton, StateView } from "@/ui/states";
import { Chip } from "@/ui/tags";
import { radius, space, useTheme } from "@/ui/theme";

const FEATURED_MAX = 6;

export default function ConsultationsScreen() {
  const t = useTranslations("consultations");
  const te = useTranslations("explore");
  const { colors } = useTheme();
  const { left, right } = useSafeAreaInsets();
  const sideInsets = { marginLeft: left, marginRight: right };
  const carouselInsets = {
    paddingLeft: left + space.gutter,
    paddingRight: right + space.gutter,
  };
  const { me } = useMe();
  const canFilter = !!me && me.staffRole !== "none";
  const [status, setStatus] = useState<ConsultationStatus | null>(null);
  const feed = useConsultationFeed(status);
  const { toggle } = useSupport();
  const photos = usePhotoViewer();

  // The newest cases with photos lead the unfiltered page; the list skips them.
  const featured =
    status === null
      ? feed.items
          .filter((item) => (item.photos?.length ?? 0) > 0)
          .slice(0, FEATURED_MAX)
      : [];
  const shown = new Set(featured.map((item) => item.id));
  const listed = feed.items.filter((item) => !shown.has(item.id));

  const filters = canFilter ? (
    <HeaderFilters>
      <Chip
        label={t("allTab")}
        selected={status === null}
        onPress={() => setStatus(null)}
        onBrand
      />
      {STATUSES.map((item) => (
        <Chip
          key={item}
          label={t(`statusLabel.${item}`)}
          selected={status === item}
          onPress={() => setStatus(item)}
          onBrand
        />
      ))}
    </HeaderFilters>
  ) : undefined;

  const header = (
    <>
      {featured.length > 0 ? (
        <View>
          <View style={sideInsets}>
            <SectionHeader title={te("highlights")} />
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.featured, carouselInsets]}
            decelerationRate="fast"
            snapToInterval={FEATURE_WIDTH + 14}
          >
            {featured.map((item) => (
              <FeatureCard key={item.id} item={item} />
            ))}
          </ScrollView>
          <View style={sideInsets}>
            <SectionHeader title={t("more")} />
          </View>
        </View>
      ) : null}
    </>
  );

  let empty = null;
  if (feed.isPending) {
    empty = <FeedSkeleton withFeatured={status === null} />;
  } else if (feed.isError) {
    empty = (
      <ErrorStateView
        offline={isNetworkError(feed.error)}
        onRetry={() => void feed.refetch()}
      />
    );
  } else {
    empty = (
      <StateView
        icon={MessageSquareText}
        title={t("empty")}
        body={t("emptyBody")}
        action={{
          label: t("new"),
          onPress: () => router.navigate("/contributions"),
        }}
      />
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <BrandHeader title={t("title")} accessory={filters} />
      <FlashList<FeedItem>
        data={listed}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={header}
        ListEmptyComponent={
          featured.length > 0 ? null : <View style={sideInsets}>{empty}</View>
        }
        ListFooterComponent={
          feed.isFetchingNextPage ? (
            <View style={sideInsets}>
              <RowSkeleton count={1} showsStatus={status === null} />
            </View>
          ) : null
        }
        contentContainerStyle={{ paddingBottom: space.xl }}
        refreshing={feed.isRefetching && !feed.isFetchingNextPage}
        onRefresh={() => void feed.refetch()}
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (feed.hasNextPage && !feed.isFetchingNextPage)
            void feed.fetchNextPage();
        }}
        renderItem={({ item }) => (
          <View style={sideInsets}>
            <FeedRow
              item={item}
              showsStatus={status === null}
              onSupport={() => toggle(item)}
              onOpenPhotos={photos.open}
            />
          </View>
        )}
      />
      {photos.viewer}
    </View>
  );
}

function RowSkeleton({
  count,
  showsStatus,
}: {
  count: number;
  showsStatus: boolean;
}) {
  return (
    <View accessibilityLabel="" style={styles.skeletonRows}>
      {Array.from({ length: count }, (_, at) => `row-${at}`).map((key) => (
        <View key={key} style={styles.skeletonRow}>
          <Skeleton width={40} height={40} rounded={20} />
          <View style={styles.skeletonText}>
            <Skeleton width="45%" height={16} />
            <Skeleton width="35%" height={13} />
            <Skeleton width="85%" height={16} />
            {showsStatus ? (
              <Skeleton width={96} height={22} rounded={11} />
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}

function FeedSkeleton({ withFeatured }: { withFeatured: boolean }) {
  return (
    <View>
      {withFeatured ? (
        <>
          <SectionHeaderPlaceholder />
          <View style={[styles.featured, styles.skeletonCarousel]}>
            {[0, 1].map((key) => (
              <Skeleton
                key={key}
                width={FEATURE_WIDTH}
                height={FEATURE_HEIGHT}
                rounded={22}
              />
            ))}
          </View>
        </>
      ) : null}
      <RowSkeleton count={4} showsStatus={withFeatured} />
    </View>
  );
}

function SectionHeaderPlaceholder() {
  return (
    <View style={styles.sectionPlaceholder}>
      <Skeleton width={140} height={20} rounded={radius.sm} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  featured: { gap: 14, paddingBottom: 6 },
  skeletonCarousel: { flexDirection: "row", paddingHorizontal: space.gutter },
  skeletonRows: { gap: 18, paddingTop: 14 },
  skeletonRow: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: space.gutter,
  },
  skeletonText: { flex: 1, gap: 8 },
  sectionPlaceholder: {
    paddingHorizontal: space.gutter,
    paddingTop: 26,
    paddingBottom: 12,
  },
});

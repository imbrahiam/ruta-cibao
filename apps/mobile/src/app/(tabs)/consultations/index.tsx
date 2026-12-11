import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { MessageSquareText, Plus } from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { useMe, useMemberAction } from "@/features/auth/session";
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
import { GroupHeader, RowGroup } from "@/ui/list";
import { ErrorStateView, Skeleton, StateView } from "@/ui/states";
import { IconButton } from "@/ui/surfaces";
import { Chip } from "@/ui/tags";
import { radius, space, useTheme } from "@/ui/theme";

const FEATURED_MAX = 6;

export default function ConsultationsScreen() {
  const t = useTranslations("consultations");
  const te = useTranslations("explore");
  const { colors } = useTheme();
  const { left, right } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const featureWidth = Math.max(
    1,
    Math.min(FEATURE_WIDTH, width - left - right - space.gutter * 2),
  );
  const gutters = {
    paddingLeft: left + space.gutter,
    paddingRight: right + space.gutter,
  };
  const { me } = useMe();
  const asMember = useMemberAction();
  const canFilter = !!me && me.staffRole !== "none";
  const [status, setStatus] = useState<ConsultationStatus | null>(null);
  const selected = canFilter ? status : null;
  const feed = useConsultationFeed(selected);
  const { toggle } = useSupport();

  const featured = useMemo(
    () =>
      selected === null
        ? feed.items
            .filter((item) => (item.photos?.length ?? 0) > 0)
            .slice(0, FEATURED_MAX)
        : [],
    [feed.items, selected],
  );
  const groups = useMemo(() => {
    const featuredIds = new Set(featured.map((item) => item.id));
    const byStatus = new Map<ConsultationStatus, FeedItem[]>();
    for (const item of feed.items) {
      if (featuredIds.has(item.id)) continue;
      const group = byStatus.get(item.status);
      if (group) group.push(item);
      else byStatus.set(item.status, [item]);
    }
    return STATUSES.flatMap((status) => {
      const items = byStatus.get(status);
      return items ? [{ status, items }] : [];
    });
  }, [feed.items, featured]);

  const contribute = () => asMember(() => router.push("/consultation/new"));
  const fetchMore = () => {
    if (feed.hasNextPage && !feed.isFetching) void feed.fetchNextPage();
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      <BrandHeader
        title={t("title")}
        trailing={
          <IconButton
            icon={Plus}
            label={t("new")}
            onPress={contribute}
            variant="floating"
          />
        }
        accessory={
          canFilter ? (
            <HeaderFilters>
              <Chip
                label={t("allTab")}
                selected={selected === null}
                onPress={() => setStatus(null)}
              />
              {STATUSES.map((item) => (
                <Chip
                  key={item}
                  label={t(`statusLabel.${item}`)}
                  selected={selected === item}
                  onPress={() => setStatus(item)}
                />
              ))}
            </HeaderFilters>
          ) : undefined
        }
      />
      <FlashList
        data={groups}
        keyExtractor={(group) => group.status}
        ListHeaderComponent={
          featured.length ? (
            <>
              <View style={gutters}>
                <GroupHeader title={te("highlights")} first />
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={[styles.carousel, gutters]}
                decelerationRate="fast"
                snapToInterval={featureWidth + space.md}
              >
                {featured.map((item) => (
                  <FeatureCard key={item.id} item={item} width={featureWidth} />
                ))}
              </ScrollView>
            </>
          ) : null
        }
        ListEmptyComponent={
          featured.length ? null : (
            <View style={gutters}>
              {feed.isPending ? (
                <FeedSkeleton
                  featureWidth={featureWidth}
                  withFeatured={selected === null}
                />
              ) : feed.isError ? (
                <ErrorStateView
                  offline={isNetworkError(feed.error)}
                  onRetry={() => void feed.refetch()}
                />
              ) : (
                <StateView
                  icon={MessageSquareText}
                  title={t("empty")}
                  body={t("emptyBody")}
                  action={{ label: t("new"), onPress: contribute }}
                />
              )}
            </View>
          )
        }
        ListFooterComponent={
          feed.isFetchingNextPage ? (
            <View style={[styles.footer, gutters]}>
              <RowGroup>
                <RowSkeleton />
              </RowGroup>
            </View>
          ) : feed.isFetchNextPageError && feed.items.length > 0 ? (
            <View style={gutters}>
              <ErrorStateView
                offline={isNetworkError(feed.error)}
                onRetry={fetchMore}
              />
            </View>
          ) : null
        }
        contentContainerStyle={{ paddingBottom: space.xl }}
        refreshing={feed.isRefetching && !feed.isFetchingNextPage}
        onRefresh={() => void feed.refetch()}
        onEndReachedThreshold={0.5}
        onEndReached={fetchMore}
        renderItem={({ item: group, index }) => (
          <View style={gutters}>
            <GroupHeader
              title={t(`groups.${group.status}`)}
              first={index === 0 && featured.length === 0}
            />
            <RowGroup>
              {group.items.map((item) => (
                <FeedRow
                  key={item.id}
                  item={item}
                  onSupport={() => toggle(item)}
                />
              ))}
            </RowGroup>
          </View>
        )}
      />
    </View>
  );
}

function RowSkeleton() {
  return (
    <View style={styles.skeletonRow}>
      <Skeleton width={48} height={48} rounded={radius.pill} />
      <View style={styles.skeletonText}>
        <Skeleton width="75%" height={18} />
        <Skeleton width="48%" height={14} />
      </View>
      <Skeleton width={36} height={18} />
    </View>
  );
}

function FeedSkeleton({
  featureWidth,
  withFeatured,
}: {
  featureWidth: number;
  withFeatured: boolean;
}) {
  return (
    <View style={styles.skeleton}>
      {withFeatured ? (
        <>
          <Skeleton width={140} height={24} />
          <Skeleton
            width={featureWidth}
            height={FEATURE_HEIGHT}
            rounded={radius.hero}
          />
        </>
      ) : null}
      <Skeleton width={156} height={24} />
      <RowGroup>
        <RowSkeleton />
        <RowSkeleton />
        <RowSkeleton />
      </RowGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  carousel: { gap: space.md },
  footer: { paddingTop: space.md },
  skeleton: { paddingTop: space.sm, gap: space.md },
  skeletonRow: {
    flexDirection: "row",
    gap: space.md,
    alignItems: "center",
    padding: space.md,
  },
  skeletonText: { flex: 1, gap: space.sm },
});

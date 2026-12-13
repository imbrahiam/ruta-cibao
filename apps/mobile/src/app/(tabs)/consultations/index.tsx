import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import {
  RefreshControl,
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
import { BrandHeader, HeaderFilters } from "@/ui/brand-header";
import { GroupHeader, RowGroup } from "@/ui/list";
import { useScrollEdge } from "@/ui/scroll-edge";
import { ErrorStateView, Reveal, Skeleton, StateView } from "@/ui/states";
import { IconButton } from "@/ui/surfaces";
import { TabScrollMarker, TabScrollView } from "@/ui/tab-scroll";
import { Chip } from "@/ui/tags";
import { radius, space, useLargeText, useTheme } from "@/ui/theme";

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
  const { scrolled, onScroll } = useScrollEdge();
  const largeText = useLargeText();
  // Offline with nothing cached the query waits (paused) instead of failing.
  const stalled = feed.isPending && feed.fetchStatus === "paused";

  const featured = useMemo(
    () =>
      // At large text sizes a carousel of fixed cards does not fit: plain rows.
      selected === null && !largeText
        ? feed.items
            .filter((item) => (item.photos?.length ?? 0) > 0)
            .slice(0, FEATURED_MAX)
        : [],
    [feed.items, selected, largeText],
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
        scrolled={scrolled}
        title={t("title")}
        trailing={
          <IconButton
            icon="plus"
            label={t("new")}
            onPress={contribute}
            variant="glass"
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
      {feed.items.length === 0 ? (
        // Loading, failed or empty: one state, centred in the free area,
        // still pulled to refresh.
        <TabScrollMarker>
          <ScrollView
            // The list ends above the tab bar, not under it.
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={[styles.state, gutters]}
            onScroll={onScroll}
            scrollEventThrottle={16}
            refreshControl={
              feed.isPending && !stalled ? undefined : (
                <RefreshControl
                  refreshing={feed.isRefetching}
                  onRefresh={() => void feed.refetch()}
                  tintColor={colors.accentInk}
                />
              )
            }
          >
            {feed.isPending && !stalled ? (
              <FeedSkeleton
                featureWidth={featureWidth}
                withFeatured={selected === null}
              />
            ) : (
              <Reveal style={styles.fill}>
                {feed.isError || stalled ? (
                  <ErrorStateView
                    error={feed.error}
                    offline={stalled}
                    layout="inline"
                    onRetry={() => void feed.refetch()}
                  />
                ) : (
                  <StateView
                    icon="messageText"
                    title={t("empty")}
                    body={t("emptyBody")}
                    action={{
                      label: t("new"),
                      icon: "plus",
                      onPress: contribute,
                    }}
                  />
                )}
              </Reveal>
            )}
          </ScrollView>
        </TabScrollMarker>
      ) : (
        <Reveal style={styles.fill}>
          <FlashList
            renderScrollComponent={TabScrollView}
            // Reaches the scroll view: the last row rests above the tab bar.
            contentInsetAdjustmentBehavior="automatic"
            data={groups}
            onScroll={onScroll}
            scrollEventThrottle={16}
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
                      <FeatureCard
                        key={item.id}
                        item={item}
                        width={featureWidth}
                      />
                    ))}
                  </ScrollView>
                </>
              ) : null
            }
            ListFooterComponent={
              feed.isFetchingNextPage ? (
                <View style={[styles.footer, gutters]}>
                  <RowGroup>
                    <RowSkeleton />
                  </RowGroup>
                </View>
              ) : feed.isFetchNextPageError ? (
                <View style={[styles.footer, gutters]}>
                  <ErrorStateView
                    error={feed.error}
                    layout="banner"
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
        </Reveal>
      )}
    </View>
  );
}

/** A feed card's shape: face, title and meta, then the support pill and menu. */
function RowSkeleton() {
  return (
    <View style={styles.skeletonRow}>
      <View style={styles.skeletonHead}>
        <Skeleton width={44} height={44} rounded={radius.pill} />
        <View style={styles.skeletonText}>
          <Skeleton width="75%" height={18} />
          <Skeleton width="48%" height={14} />
        </View>
      </View>
      <View style={styles.skeletonHead}>
        <Skeleton width={128} height={44} rounded={radius.pill} />
        <Skeleton width={40} height={40} rounded={radius.pill} />
      </View>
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
  fill: { flex: 1 },
  state: { flexGrow: 1, paddingBottom: space.xl },
  carousel: { gap: space.md },
  footer: { paddingTop: space.md },
  skeleton: { paddingTop: space.sm, gap: space.md },
  skeletonRow: { gap: space.md, padding: space.md },
  skeletonHead: { flexDirection: "row", gap: 14, alignItems: "center" },
  skeletonText: { flex: 1, gap: space.sm },
});

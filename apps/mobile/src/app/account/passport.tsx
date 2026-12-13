import { useInfiniteQuery } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import { useMemo } from "react";
import { FlatList, RefreshControl, StyleSheet, View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { isNetworkError } from "@/features/offline/fallback";
import { orpc } from "@/lib/api";
import { CardSlice } from "@/ui/card-slice";
import { CategoryBadge } from "@/ui/category-badge";
import { dateFact, townFact } from "@/ui/facts";
import { Figure } from "@/ui/figure";
import { ActivityRow, GroupHeader, ROW_GAP } from "@/ui/list";
import { ErrorStateView, Reveal, Skeleton, StateView } from "@/ui/states";
import { metrics, radius, space, useTheme } from "@/ui/theme";

const PAGE_SIZE = 24;

export default function PassportScreen() {
  const t = useTranslations("account");
  const tc = useTranslations("common");
  const format = useFormatter();
  const { colors } = useTheme();
  const { signedIn, isPending } = useMe();
  const passport = useInfiniteQuery({
    ...orpc.passport.list.infiniteOptions({
      input: (offset: number) => ({ offset, limit: PAGE_SIZE }),
      initialPageParam: 0,
      getNextPageParam: (last, _pages, lastOffset) => {
        const next = lastOffset + last.items.length;
        return last.items.length > 0 && next < last.total ? next : undefined;
      },
    }),
    enabled: signedIn,
  });
  const offline = passport.fetchStatus === "paused";
  const total = passport.data?.pages[0]?.total ?? 0;
  const items = useMemo(
    () =>
      signedIn
        ? (passport.data?.pages.flatMap((page) => page.items) ?? [])
        : [],
    [signedIn, passport.data],
  );
  const loading = isPending || (signedIn && passport.isPending && !offline);
  const failed = signedIn && !passport.data && !loading;

  const list = (
    <FlatList
      style={[styles.list, { backgroundColor: colors.page }]}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      data={items}
      keyExtractor={(item) => item.id}
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (passport.hasNextPage && !passport.isFetchingNextPage)
          void passport.fetchNextPage();
      }}
      refreshControl={
        signedIn ? (
          <RefreshControl
            refreshing={passport.isRefetching && !passport.isFetchingNextPage}
            onRefresh={() => void passport.refetch()}
            tintColor={colors.accentInk}
          />
        ) : undefined
      }
      ListHeaderComponent={
        items.length > 0 ? (
          <View>
            <Figure
              id="passport-total"
              value={total}
              unit={t("passportStamps")}
              accessibilityLabel={t("passportLede", { count: total })}
            />
            <GroupHeader title={t("passportRecent")} />
          </View>
        ) : undefined
      }
      ListFooterComponent={
        passport.isFetchingNextPage ? (
          <View style={[styles.footer, { backgroundColor: colors.card }]}>
            <StampSkeleton />
          </View>
        ) : undefined
      }
      ListEmptyComponent={
        loading ? (
          <View style={styles.loading} accessibilityLabel={tc("loading")}>
            <Skeleton width="35%" height={56} />
            <View style={[styles.skeletons, { backgroundColor: colors.card }]}>
              {[1, 2, 3, 4, 5].map((row) => (
                <StampSkeleton key={row} />
              ))}
            </View>
          </View>
        ) : !signedIn ? (
          <StateView
            icon="stamp"
            title={t("signedOutTitle")}
            body={t("signedOutBody")}
            action={{
              label: t("signIn"),
              onPress: () => router.push("/sign-in"),
            }}
          />
        ) : failed ? (
          <ErrorStateView
            layout="inline"
            offline={offline || isNetworkError(passport.error)}
            onRetry={() => void passport.refetch()}
          />
        ) : (
          <StateView
            icon="stamp"
            title={t("passportEmptyTitle")}
            body={t("passportEmptyBody")}
            action={{
              label: t("passportExplore"),
              icon: "compass",
              onPress: () => router.dismissTo("/discover"),
            }}
          />
        )
      }
      renderItem={({ item: { place, stampedAt }, index }) => (
        <CardSlice
          index={index}
          count={items.length + (passport.isFetchingNextPage ? 1 : 0)}
        >
          <ActivityRow
            inset
            testID={`passport-stamp-${index}`}
            leading={
              <CategoryBadge
                icon={null}
                color={place?.categoryColor}
                size={48}
              />
            }
            title={place?.name ?? t("passportRemoved")}
            facts={[
              place ? townFact(place.municipalityName) : null,
              dateFact(
                format.dateTime(new Date(stampedAt), {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                }),
              ),
            ].filter((fact) => fact !== null)}
            onPress={
              place ? () => router.push(`/place/${place.slug}`) : undefined
            }
          />
        </CardSlice>
      )}
    />
  );
  return (
    <>
      <Stack.Screen options={{ title: t("passport") }} />
      {loading ? list : <Reveal style={styles.list}>{list}</Reveal>}
    </>
  );
}

/** One stamp row while the passport loads: a face, two lines. */
function StampSkeleton() {
  return (
    <View style={styles.skeletonRow}>
      <Skeleton width={48} height={48} rounded={radius.input} />
      <View style={styles.skeletonText}>
        <Skeleton width="58%" height={16} />
        <Skeleton width="42%" height={14} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  content: {
    flexGrow: 1,
    width: "100%",
    maxWidth: metrics.readable,
    alignSelf: "center",
    padding: space.gutter,
    paddingBottom: space.xxl,
  },
  loading: { gap: space.lg },
  skeletons: { borderRadius: radius.card, borderCurve: "continuous" },
  footer: {
    borderBottomLeftRadius: radius.card,
    borderBottomRightRadius: radius.card,
    borderCurve: "continuous",
  },
  skeletonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: ROW_GAP,
    padding: space.md,
  },
  skeletonText: { flex: 1, gap: space.sm },
});

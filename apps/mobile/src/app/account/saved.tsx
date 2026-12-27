import { useQuery } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import { FlatList, RefreshControl, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { isNetworkError } from "@/features/offline/fallback";
import { orpc } from "@/lib/api";
import { acceptLink } from "@/lib/deep-links";
import { CardSlice } from "@/ui/card-slice";
import { CategoryBadge } from "@/ui/category-badge";
import { Icon } from "@/ui/icon";
import { ActivityRow, ROW_GAP } from "@/ui/list";
import { ErrorStateView, Reveal, Skeleton, StateView } from "@/ui/states";
import { metrics, radius, space, useTheme } from "@/ui/theme";

function openMap(slug?: string) {
  if (slug && !acceptLink(`/s/place/${slug}`)) return;
  router.dismissTo("/");
}

export default function SavedPlacesScreen() {
  const t = useTranslations("explore");
  const tc = useTranslations("common");
  const { colors } = useTheme();
  const { signedIn, isPending } = useMe();
  const saved = useQuery({
    ...orpc.places.saved.queryOptions(),
    enabled: signedIn,
  });
  const waitingOffline = saved.fetchStatus === "paused";
  const loading = isPending || (signedIn && saved.isPending && !waitingOffline);
  const items = signedIn ? (saved.data ?? []) : [];
  const list = (
    <FlatList
      style={[styles.list, { backgroundColor: colors.page }]}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      data={items}
      keyExtractor={(item) => item.id}
      refreshControl={
        signedIn ? (
          <RefreshControl
            refreshing={saved.isRefetching}
            onRefresh={() => void saved.refetch()}
            tintColor={colors.accentInk}
          />
        ) : undefined
      }
      ListEmptyComponent={
        loading ? (
          <View
            style={[styles.loading, { backgroundColor: colors.card }]}
            accessibilityLabel={tc("loading")}
          >
            {[1, 2, 3].map((row) => (
              <View key={row} style={styles.skeletonRow}>
                <Skeleton width={48} height={48} rounded={radius.input} />
                <View style={styles.skeletonText}>
                  <Skeleton width="62%" height={16} />
                  <Skeleton width="40%" height={14} />
                </View>
                <Skeleton width={18} height={18} rounded={9} />
              </View>
            ))}
          </View>
        ) : signedIn && (saved.isError || waitingOffline) ? (
          <ErrorStateView
            layout="inline"
            offline={waitingOffline || isNetworkError(saved.error)}
            onRetry={() => void saved.refetch()}
          />
        ) : (
          <StateView
            icon="bookmark"
            title={signedIn ? t("savedEmpty") : t("savedSignedOut")}
            body={signedIn ? t("savedEmptyBody") : undefined}
            action={
              signedIn
                ? { label: t("savedExplore"), onPress: () => openMap() }
                : {
                    label: t("signIn"),
                    onPress: () => router.push("/sign-in"),
                  }
            }
          />
        )
      }
      renderItem={({ item, index }) => (
        <CardSlice index={index} count={items.length}>
          <ActivityRow
            inset
            testID={`saved-${item.slug}`}
            title={item.name}
            meta={[item.categoryName, item.municipalityName]
              .filter(Boolean)
              .join("\n")}
            leading={
              <CategoryBadge icon={item.icon} color={item.color} size={48} />
            }
            trailing={
              <Icon name="arrowUpRight" color="textTertiary" size={18} />
            }
            onPress={() => openMap(item.slug)}
          />
        </CardSlice>
      )}
    />
  );
  return (
    <>
      <Stack.Screen
        options={{ title: t("saved"), headerLargeTitleEnabled: false }}
      />
      {loading ? list : <Reveal style={styles.list}>{list}</Reveal>}
    </>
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
  loading: { borderRadius: radius.card, borderCurve: "continuous" },
  skeletonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: ROW_GAP,
    padding: space.md,
  },
  skeletonText: { flex: 1, gap: space.sm },
});

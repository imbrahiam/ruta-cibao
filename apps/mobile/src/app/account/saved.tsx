import { useQuery } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import { ArrowUpRight, Bookmark } from "lucide-react-native";
import { FlatList, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { isNetworkError } from "@/features/offline/fallback";
import { orpc } from "@/lib/api";
import { acceptLink } from "@/lib/deep-links";
import { CategoryBadge } from "@/ui/category-badge";
import { Icon } from "@/ui/icon";
import { ActivityRow } from "@/ui/list";
import { ErrorStateView, SkeletonLine, StateView } from "@/ui/states";
import { Card } from "@/ui/surfaces";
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
  return (
    <>
      <Stack.Screen
        options={{ title: t("saved"), headerLargeTitleEnabled: false }}
      />
      <FlatList
        style={{ backgroundColor: colors.page }}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        data={signedIn ? (saved.data ?? []) : []}
        keyExtractor={(item) => item.id}
        refreshing={saved.isRefetching}
        onRefresh={signedIn ? () => void saved.refetch() : undefined}
        ListEmptyComponent={
          isPending || (signedIn && saved.isPending && !waitingOffline) ? (
            <View style={styles.loading} accessibilityLabel={tc("loading")}>
              {[1, 2, 3].map((row) => (
                <Card key={row}>
                  <SkeletonLine width="72%" lineHeight={28} barHeight={16} />
                  <SkeletonLine width="55%" />
                </Card>
              ))}
            </View>
          ) : signedIn && (saved.isError || waitingOffline) ? (
            <ErrorStateView
              offline={waitingOffline || isNetworkError(saved.error)}
              onRetry={() => void saved.refetch()}
            />
          ) : (
            <StateView
              icon={Bookmark}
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
          <View
            style={[
              styles.row,
              { backgroundColor: colors.card },
              index === 0 && styles.first,
              index === (saved.data?.length ?? 0) - 1 && styles.last,
            ]}
          >
            <ActivityRow
              title={item.name}
              meta={[item.categoryName, item.municipalityName]
                .filter(Boolean)
                .join("\n")}
              leading={
                <CategoryBadge icon={item.icon} color={item.color} size={48} />
              }
              trailing={
                <Icon as={ArrowUpRight} color="textTertiary" size={18} />
              }
              onPress={() => openMap(item.slug)}
            />
          </View>
        )}
      />
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    width: "100%",
    maxWidth: metrics.readable,
    alignSelf: "center",
    padding: space.gutter,
    paddingBottom: space.xxl,
  },
  row: { paddingHorizontal: space.md },
  first: {
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
  },
  last: {
    borderBottomLeftRadius: radius.card,
    borderBottomRightRadius: radius.card,
  },
  loading: { gap: space.sm },
});

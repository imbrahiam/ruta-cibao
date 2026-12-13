import { useQuery } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { isNetworkError } from "@/features/offline/fallback";
import { orpc } from "@/lib/api";
import { Figure } from "@/ui/figure";
import { Row, RowGroup } from "@/ui/list";
import { ErrorStateView, Skeleton, StateView } from "@/ui/states";
import { metrics, radius, space, useTheme } from "@/ui/theme";

export default function PassportScreen() {
  const t = useTranslations("account");
  const tc = useTranslations("common");
  const format = useFormatter();
  const { colors } = useTheme();
  const { signedIn, isPending } = useMe();
  const passport = useQuery({
    ...orpc.passport.list.queryOptions({ input: { limit: 50 } }),
    enabled: signedIn,
  });
  const offline = passport.fetchStatus === "paused";
  const data = signedIn ? passport.data : undefined;

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.page }}
      contentContainerStyle={styles.content}
      refreshControl={
        signedIn ? (
          <RefreshControl
            refreshing={passport.isRefetching}
            onRefresh={() => void passport.refetch()}
            tintColor={colors.accentInk}
          />
        ) : undefined
      }
    >
      <Stack.Screen options={{ title: t("passport") }} />
      {data?.items.length ? (
        <>
          <Figure
            id="passport-total"
            value={data.total}
            unit={t("passportStamps")}
            accessibilityLabel={t("passportLede", { count: data.total })}
          />
          <RowGroup>
            {data.items.map(({ id, place, stampedAt }) => (
              <Row
                key={id}
                icon="stamp"
                title={place?.name ?? t("passportRemoved")}
                subtitle={place?.municipalityName}
                chip={{
                  label: format.dateTime(new Date(stampedAt), {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  }),
                }}
                onPress={
                  place ? () => router.push(`/place/${place.slug}`) : undefined
                }
              />
            ))}
          </RowGroup>
        </>
      ) : isPending || (signedIn && passport.isPending && !offline) ? (
        <View style={styles.loading} accessibilityLabel={tc("loading")}>
          <Skeleton width="35%" height={56} />
          <Skeleton height={168} rounded={radius.card} />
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
      ) : !data ? (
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
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    width: "100%",
    maxWidth: metrics.readable,
    alignSelf: "center",
    gap: space.md,
    padding: space.gutter,
    paddingBottom: space.xxl,
  },
  loading: { gap: space.md },
});

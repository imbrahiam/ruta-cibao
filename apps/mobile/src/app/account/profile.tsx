import { router, Stack } from "expo-router";
import {
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useTranslations } from "use-intl";
import { useHomeTownName } from "@/features/account/use-home-town";
import { useMe } from "@/features/auth/session";
import { isNetworkError } from "@/features/offline/fallback";
import { BadgesCard } from "@/features/reputation/badges-card";
import {
  ProfileHero,
  ProfileHeroSkeleton,
} from "@/features/reputation/profile-hero";
import { RankCard } from "@/features/reputation/rank-card";
import { RewardsSection } from "@/features/reputation/rewards-section";
import { useReputation } from "@/features/reputation/use-reputation";
import {
  ErrorStateView,
  Reveal,
  Skeleton,
  SkeletonLine,
  StateView,
} from "@/ui/states";
import { Card, IconButton } from "@/ui/surfaces";
import { metrics, space, useTheme } from "@/ui/theme";

export default function ProfileScreen() {
  const t = useTranslations("account");
  const tc = useTranslations("common");
  const { colors } = useTheme();
  const { me, isPending, refetch } = useMe();
  const town = useHomeTownName();
  const reputation = useReputation();
  const waitingOffline = reputation.fetchStatus === "paused";
  const member = me?.kind === "member" ? me : undefined;
  const refresh = () => void Promise.all([refetch(), reputation.refetch()]);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.page }}
      contentContainerStyle={styles.content}
      refreshControl={
        member ? (
          <RefreshControl
            refreshing={reputation.isRefetching}
            onRefresh={refresh}
            tintColor={colors.accentInk}
          />
        ) : undefined
      }
    >
      <Stack.Screen
        options={{
          title: t("profile"),
          headerLargeTitleEnabled: false,
          // Android's bar draws the disc; iOS uses the system bar button
          // below, the same glass as the back chevron (a floating disc in the
          // bar's own glass drew a ring inside a ring).
          headerRight:
            member && Platform.OS === "android"
              ? () => (
                  <IconButton
                    icon="pencil"
                    variant="floating"
                    flat
                    label={t("editProfile")}
                    onPress={() => router.push("/account/edit-profile")}
                  />
                )
              : undefined,
        }}
      />
      {member && Platform.OS === "ios" ? (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button
            icon="pencil"
            accessibilityLabel={t("editProfile")}
            onPress={() => router.push("/account/edit-profile")}
          />
        </Stack.Toolbar>
      ) : null}
      {member ? (
        <Reveal style={styles.blocks}>
          <ProfileHero
            name={member.displayName}
            image={member.image}
            place={town}
            residencyVerified={member.residencyVerified}
            reputation={reputation.data}
            onExplainResident={() => router.push("/account/resident")}
          />
          {reputation.data ? (
            <>
              <RankCard
                reputation={reputation.data}
                onKnowMore={() => router.push("/account/rank")}
              />
              <BadgesCard reputation={reputation.data} />
              <RewardsSection reputation={reputation.data} />
            </>
          ) : reputation.isError || waitingOffline ? (
            <ErrorStateView
              layout="inline"
              offline={waitingOffline || isNetworkError(reputation.error)}
              onRetry={() => void reputation.refetch()}
            />
          ) : (
            <ProfilePlaceholder label={tc("loading")} />
          )}
        </Reveal>
      ) : isPending ? (
        <ProfilePlaceholder label={tc("loading")} />
      ) : (
        <StateView
          icon="user"
          title={t("signedOutTitle")}
          body={t("signedOutBody")}
          action={{
            label: t("signIn"),
            onPress: () => router.push("/sign-in"),
          }}
        />
      )}
    </ScrollView>
  );
}

function ProfilePlaceholder({ label }: { label: string }) {
  return (
    <View accessible accessibilityLabel={label} style={styles.blocks}>
      <ProfileHeroSkeleton />
      <Card style={styles.placeholder}>
        <View style={styles.placeholderHead}>
          <Skeleton width={44} height={44} rounded={22} />
          <View style={styles.placeholderText}>
            <SkeletonLine width="60%" lineHeight={28} barHeight={18} />
            <SkeletonLine width="40%" />
          </View>
        </View>
        <Skeleton width="38%" height={56} />
        <Skeleton height={8} rounded={4} />
      </Card>
      <Card style={styles.placeholder}>
        <SkeletonLine width="45%" lineHeight={28} barHeight={18} />
        <View style={styles.placeholderSeals}>
          {[1, 2, 3, 4].map((seal) => (
            <Skeleton key={seal} width={58} height={58} rounded={29} />
          ))}
        </View>
      </Card>
      <Card style={styles.placeholder}>
        <SkeletonLine width="50%" lineHeight={28} barHeight={18} />
        <SkeletonLine width="85%" />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    width: "100%",
    maxWidth: metrics.readable,
    alignSelf: "center",
    padding: space.gutter,
    paddingBottom: space.xxl,
  },
  blocks: { gap: space.lg },
  placeholder: { gap: space.md },
  placeholderHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  placeholderText: { flex: 1 },
  placeholderSeals: { flexDirection: "row", justifyContent: "space-between" },
});

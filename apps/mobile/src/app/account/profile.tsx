import { router, Stack } from "expo-router";
import { Pencil, UserRound } from "lucide-react-native";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { useHomeTownName } from "@/features/account/use-home-town";
import { useMe } from "@/features/auth/session";
import { isNetworkError } from "@/features/offline/fallback";
import { BadgesCard } from "@/features/reputation/badges-card";
import { ProfileHero } from "@/features/reputation/profile-hero";
import { RankCard } from "@/features/reputation/rank-card";
import { RewardsSection } from "@/features/reputation/rewards-section";
import { useReputation } from "@/features/reputation/use-reputation";
import { ErrorStateView, SkeletonLine, StateView } from "@/ui/states";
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
      style={{ backgroundColor: colors.grouped }}
      contentContainerStyle={styles.content}
      refreshControl={
        member ? (
          <RefreshControl
            refreshing={reputation.isRefetching}
            onRefresh={refresh}
            tintColor={colors.accent}
          />
        ) : undefined
      }
    >
      <Stack.Screen
        options={{
          title: t("profile"),
          headerLargeTitleEnabled: false,
          headerRight: member
            ? () => (
                <IconButton
                  icon={Pencil}
                  label={t("editProfile")}
                  onPress={() => router.push("/account/edit-profile")}
                />
              )
            : undefined,
        }}
      />
      {member ? (
        <>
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
              offline={waitingOffline || isNetworkError(reputation.error)}
              onRetry={() => void reputation.refetch()}
            />
          ) : (
            <ProfilePlaceholder label={tc("loading")} />
          )}
        </>
      ) : isPending ? (
        <ProfilePlaceholder label={tc("loading")} />
      ) : (
        <StateView
          icon={UserRound}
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
    <View accessibilityLabel={label}>
      <Card style={styles.placeholder}>
        <SkeletonLine width="64%" lineHeight={38} barHeight={22} />
        <SkeletonLine width="42%" lineHeight={25} barHeight={16} />
        <SkeletonLine width="100%" lineHeight={20} barHeight={10} />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    width: "100%",
    maxWidth: metrics.readable,
    alignSelf: "center",
    padding: space.gutter,
    gap: space.md,
    paddingBottom: space.xxl,
  },
  placeholder: { gap: space.sm },
});

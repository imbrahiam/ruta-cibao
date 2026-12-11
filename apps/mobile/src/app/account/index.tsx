import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Application from "expo-application";
import { router } from "expo-router";
import {
  Bell,
  Bookmark,
  CloudDownload,
  EyeOff,
  Info,
  ListChecks,
  LogIn,
  LogOut,
  Palette,
  Pencil,
  ShieldCheck,
  Stamp,
  Trash2,
  UserRound,
} from "lucide-react-native";
import { useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFormatter, useTranslations } from "use-intl";
import { useHomeTownName } from "@/features/account/use-home-town";
import { signOutLocally, useMe } from "@/features/auth/session";
import { useOfflineStatus } from "@/features/offline/store";
import { ProfileHero } from "@/features/reputation/profile-hero";
import { useReputation } from "@/features/reputation/use-reputation";
import { useStaffPending } from "@/features/staff/gestion-data";
import { useStaffRole } from "@/features/staff/step-up";
import { orpc } from "@/lib/api";
import { BrandMark } from "@/ui/brand";
import { PillButton } from "@/ui/button";
import { GroupHeader, Row, RowGroup } from "@/ui/list";
import { RankEmblem } from "@/ui/reputation";
import { SheetBar } from "@/ui/sheet-header";
import { Skeleton } from "@/ui/states";
import { Card } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { metrics, radius, space, useAppearance, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";

export default function AccountScreen() {
  const t = useTranslations("account");
  const format = useFormatter();
  const choice = useAppearance();
  const tr = useTranslations("reputation");
  const notificationSettings = useTranslations("notificationSettings");
  const ts = useTranslations("safety");
  const td = useTranslations("accountDeletion");
  const to = useTranslations("offline");
  const tg = useTranslations("gestion");
  const appearance = useTranslations("appearance");
  const tc = useTranslations("common");
  const offline = useOfflineStatus();
  const { colors } = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { me, signedIn, isPending } = useMe();
  const staffRole = useStaffRole();
  const town = useHomeTownName();
  const reputation = useReputation();
  const saved = useQuery({
    ...orpc.places.saved.queryOptions(),
    enabled: signedIn,
  });
  const passport = useQuery({
    ...orpc.passport.list.queryOptions({ input: { limit: 1 } }),
    enabled: signedIn,
  });
  const pending = useStaffPending(staffRole ? (me?.userId ?? null) : null);
  const [refreshing, setRefreshing] = useState(false);

  const signOut = async () => {
    await signOutLocally(queryClient);
    toast.show({ title: t("signedOut") });
  };

  const refresh = async () => {
    setRefreshing(true);
    await Promise.allSettled([
      queryClient.invalidateQueries({ queryKey: orpc.me.get.queryKey() }),
      queryClient.invalidateQueries({
        queryKey: orpc.reputation.get.queryKey(),
      }),
      saved.refetch(),
      passport.refetch(),
      ...(staffRole ? [pending.refetch()] : []),
    ]);
    setRefreshing(false);
  };

  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.page, { backgroundColor: colors.page }]}
    >
      <SheetBar title={t("title")} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.page }}
        contentContainerStyle={styles.content}
        refreshControl={
          signedIn ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void refresh()}
              tintColor={colors.accent}
            />
          ) : undefined
        }
      >
        {isPending ? (
          <View style={styles.profileSkeleton}>
            <Skeleton width={64} height={64} rounded={32} />
            <Skeleton width="55%" height={32} />
            <Skeleton width="30%" height={56} />
          </View>
        ) : signedIn && me?.kind === "member" ? (
          <View style={styles.profile}>
            <ProfileHero
              name={me.displayName}
              image={me.image}
              place={town}
              residencyVerified={me.residencyVerified}
              reputation={reputation.data}
              onExplainResident={() => router.push("/account/resident")}
            />
            <View style={styles.actions}>
              <PillButton
                label={t("editProfile")}
                icon={Pencil}
                kind="quiet"
                compact
                fill={false}
                onPress={() => router.push("/account/edit-profile")}
              />
            </View>
            <Card style={styles.score}>
              {reputation.data ? (
                <>
                  <View style={styles.rank}>
                    <RankEmblem rank={reputation.data.rank} size={28} />
                    <Text variant="heading">
                      {tr(`rank.${reputation.data.rank}`)}
                    </Text>
                  </View>
                  <Text variant="figure">
                    {format.number(reputation.data.points)}
                  </Text>
                  <Text tone="secondary" variant="callout">
                    {tr("pointsLabel")}
                  </Text>
                </>
              ) : reputation.isPending &&
                reputation.fetchStatus !== "paused" ? (
                <Skeleton width="38%" height={56} rounded={radius.input} />
              ) : (
                <Text variant="callout" tone="secondary">
                  {reputation.fetchStatus === "paused"
                    ? tc("offline")
                    : tc("errorTitle")}
                </Text>
              )}
              <PillButton
                label={tr("overview")}
                icon={UserRound}
                kind="quiet"
                compact
                fill={false}
                onPress={() => router.push("/account/profile")}
                testID="account-header"
              />
            </Card>
          </View>
        ) : (
          <Card style={styles.hero}>
            <BrandMark size={64} />
            <Text variant="title" align="center">
              {t("signedOutTitle")}
            </Text>
            <Text tone="secondary" align="center">
              {t("signedOutBody")}
            </Text>
            <PillButton
              label={t("signIn")}
              icon={LogIn}
              onPress={() => router.push("/sign-in")}
              testID="account-sign-in"
            />
          </Card>
        )}

        {signedIn ? (
          <RowGroup>
            <Row
              title={t("saved")}
              icon={Bookmark}
              chip={
                saved.data
                  ? { label: format.number(saved.data.length) }
                  : undefined
              }
              onPress={() => router.push("/account/saved")}
            />
            <Row
              title={t("passport")}
              icon={Stamp}
              chip={
                passport.data
                  ? { label: format.number(passport.data.total) }
                  : undefined
              }
              onPress={() => router.push("/account/passport")}
            />
          </RowGroup>
        ) : null}

        {staffRole ? (
          <RowGroup>
            <Row
              title={tg("title")}
              icon={ListChecks}
              badge={pending.data}
              onPress={() => router.push("/staff")}
              testID="account-gestion"
            />
          </RowGroup>
        ) : null}

        <GroupHeader title={t("settings")} />
        <RowGroup>
          {signedIn ? (
            <Row
              title={notificationSettings("title")}
              icon={Bell}
              onPress={() => router.push("/account/notifications")}
              testID="account-notifications"
            />
          ) : null}
          {signedIn ? (
            <Row
              title={ts("blocks.title")}
              icon={EyeOff}
              onPress={() => router.push("/account/blocked")}
              testID="account-blocked"
            />
          ) : null}
          <Row
            title={to("rowTitle")}
            chip={offline.ready ? { label: to("rowReadyValue") } : undefined}
            icon={CloudDownload}
            onPress={() => router.push("/account/offline")}
            testID="account-offline"
          />
        </RowGroup>

        <RowGroup>
          <Row
            title={appearance("title")}
            icon={Palette}
            chip={{ label: appearance(choice) }}
            onPress={() => router.push("/account/appearance")}
            testID="account-appearance"
          />
          <Row
            title={t("privacy")}
            icon={ShieldCheck}
            onPress={() => router.push("/account/privacy")}
          />
          <Row
            title={t("aboutApp")}
            icon={Info}
            chip={
              Application.nativeApplicationVersion
                ? { label: Application.nativeApplicationVersion }
                : undefined
            }
            onPress={() => router.push("/account/about")}
          />
        </RowGroup>

        {signedIn ? (
          <>
            <RowGroup>
              <Row
                title={t("signOut")}
                icon={LogOut}
                destructive
                onPress={signOut}
                testID="account-sign-out"
              />
            </RowGroup>
            <RowGroup>
              <Row
                title={td("rowTitle")}
                subtitle={td("rowHint")}
                icon={Trash2}
                destructive
                onPress={() => router.push("/account/delete")}
                testID="account-delete"
              />
            </RowGroup>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: {
    width: "100%",
    maxWidth: metrics.readable,
    alignSelf: "center",
    paddingHorizontal: space.gutter,
    paddingBottom: space.xxl,
    gap: space.md,
  },
  profile: { gap: space.md },
  profileSkeleton: { gap: space.md, paddingVertical: space.md },
  actions: { alignItems: "flex-start" },
  score: { gap: space.xs, alignItems: "flex-start" },
  rank: { flexDirection: "row", alignItems: "center", gap: space.sm },
  hero: { alignItems: "center", gap: space.md, padding: space.lg },
});

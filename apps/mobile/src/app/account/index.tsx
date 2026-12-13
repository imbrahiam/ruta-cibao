import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Application from "expo-application";
import { router } from "expo-router";
import { useState } from "react";
import {
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFormatter, useTranslations } from "use-intl";
import { useHomeTownName } from "@/features/account/use-home-town";
import { signOutLocally, useMe } from "@/features/auth/session";
import { hasDrafts } from "@/features/offline/drafts";
import { useOutbox } from "@/features/offline/outbox";
import { useOfflineStatus } from "@/features/offline/store";
import { ProfileHero } from "@/features/reputation/profile-hero";
import { useReputation } from "@/features/reputation/use-reputation";
import { useStaffPending } from "@/features/staff/gestion-data";
import { useStaffRole } from "@/features/staff/step-up";
import { orpc } from "@/lib/api";
import { PillButton } from "@/ui/button";
import { Figure } from "@/ui/figure";
import { Icon } from "@/ui/icon";
import { GroupHeader, Row, RowGroup } from "@/ui/list";
import { RankEmblem } from "@/ui/reputation";
import { useScrollEdge } from "@/ui/scroll-edge";
import { SheetBar } from "@/ui/sheet-header";
import { Skeleton } from "@/ui/states";
import { Card } from "@/ui/surfaces";
import { HeaderScrollMarker } from "@/ui/tab-scroll";
import { Text } from "@/ui/text";
import { metrics, radius, space, useAppearance, useTheme } from "@/ui/theme";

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
  const outbox = useOutbox();
  const { colors } = useTheme();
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
  const edge = useScrollEdge();

  const signOut = async () => {
    await signOutLocally(queryClient);
  };

  const confirmSignOut = () => {
    const unsent = outbox.items.length;
    const body =
      unsent > 0
        ? t("signOutConfirmUnsent", { count: unsent })
        : t("signOutConfirmBody");
    Alert.alert(
      t("signOutConfirmTitle"),
      hasDrafts() ? `${body} ${t("signOutConfirmDrafts")}` : body,
      [
        { text: tc("cancel"), style: "cancel" },
        {
          text: t("signOut"),
          style: "destructive",
          onPress: () => void signOut(),
        },
      ],
    );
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
      <SheetBar
        title={t("title")}
        scrolled={edge.scrolled}
        edgeColor={colors.page}
      />
      <HeaderScrollMarker>
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          onScroll={edge.onScroll}
          scrollEventThrottle={16}
          style={{ backgroundColor: colors.page }}
          contentContainerStyle={styles.content}
          refreshControl={
            signedIn ? (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => void refresh()}
                tintColor={colors.accentInk}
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
                  icon="pencil"
                  kind="quiet"
                  compact
                  fill={false}
                  onPress={() => router.push("/account/edit-profile")}
                />
              </View>
              <Card style={styles.score}>
                {reputation.data ? (
                  <Figure
                    id="account-points"
                    value={reputation.data.points}
                    unit={tr("pointsLabel")}
                  />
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
                <View style={styles.rankRow}>
                  {reputation.data ? (
                    <View style={styles.rank}>
                      <RankEmblem rank={reputation.data.rank} size={28} />
                      <Text variant="heading">
                        {tr(`rank.${reputation.data.rank}`)}
                      </Text>
                    </View>
                  ) : (
                    <View />
                  )}
                  <PillButton
                    label={tr("overview")}
                    icon="user"
                    kind="quiet"
                    compact
                    fill={false}
                    onPress={() => router.push("/account/profile")}
                    testID="account-header"
                  />
                </View>
              </Card>
            </View>
          ) : (
            <Card style={styles.hero}>
              <View
                style={[styles.disc, { backgroundColor: colors.brandSoft }]}
              >
                <Icon
                  name="user"
                  size={32}
                  color="accentInk"
                  weight="semibold"
                />
              </View>
              <Text variant="title">{t("signedOutTitle")}</Text>
              <Text tone="secondary">{t("signedOutBody")}</Text>
              <PillButton
                label={t("signIn")}
                icon="logIn"
                onPress={() => router.push("/sign-in")}
                testID="account-sign-in"
              />
            </Card>
          )}

          {signedIn ? (
            <RowGroup>
              <Row
                title={t("saved")}
                icon="bookmark"
                chip={
                  saved.data?.length
                    ? { label: format.number(saved.data.length) }
                    : undefined
                }
                onPress={() => router.push("/account/saved")}
              />
              <Row
                title={t("passport")}
                icon="stamp"
                chip={
                  passport.data?.total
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
                icon="listChecks"
                badge={pending.data}
                onPress={() => router.push("/staff")}
                testID="account-gestion"
              />
            </RowGroup>
          ) : null}

          {/* One block, so the title sits its own 12 above its rows. */}
          <View>
            <GroupHeader title={t("settings")} first />
            <RowGroup>
              {signedIn ? (
                <Row
                  title={notificationSettings("title")}
                  icon="bell"
                  onPress={() => router.push("/account/notifications")}
                  testID="account-notifications"
                />
              ) : null}
              {signedIn ? (
                <Row
                  title={ts("blocks.title")}
                  icon="eyeOff"
                  onPress={() => router.push("/account/blocked")}
                  testID="account-blocked"
                />
              ) : null}
              <Row
                title={to("rowTitle")}
                chip={
                  offline.ready ? { label: to("rowReadyValue") } : undefined
                }
                icon="cloudDownload"
                onPress={() => router.push("/account/offline")}
                testID="account-offline"
              />
            </RowGroup>
          </View>

          <RowGroup>
            <Row
              title={appearance("title")}
              icon="palette"
              chip={{ label: appearance(choice) }}
              onPress={() => router.push("/account/appearance")}
              testID="account-appearance"
            />
            <Row
              title={t("privacy")}
              icon="shieldCheck"
              onPress={() => router.push("/account/privacy")}
            />
            <Row
              title={t("aboutApp")}
              icon="info"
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
                  icon="logOut"
                  chevron={false}
                  onPress={confirmSignOut}
                  testID="account-sign-out"
                />
              </RowGroup>
              <View>
                <RowGroup>
                  <Row
                    title={td("rowTitle")}
                    subtitle={td("rowHint")}
                    icon="trash"
                    destructive
                    onPress={() => router.push("/account/delete")}
                    testID="account-delete"
                  />
                </RowGroup>
              </View>
            </>
          ) : null}
        </ScrollView>
      </HeaderScrollMarker>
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
    gap: space.lg,
  },
  profile: { gap: space.md },
  profileSkeleton: { gap: space.md, paddingVertical: space.md },
  actions: { alignItems: "flex-start" },
  score: { gap: space.xs, alignItems: "flex-start" },
  rankRow: {
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  rank: { flexDirection: "row", alignItems: "center", gap: space.sm },
  hero: { alignItems: "flex-start", gap: space.md, padding: space.lg },
  disc: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
  },
});

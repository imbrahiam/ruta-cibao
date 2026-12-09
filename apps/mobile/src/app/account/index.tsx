import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Application from "expo-application";
import { router, Stack } from "expo-router";
import {
  Bell,
  Bookmark,
  ChevronRight,
  CloudDownload,
  EyeOff,
  Info,
  ListChecks,
  LogOut,
  Palette,
  ShieldCheck,
  Stamp,
  Star,
  Trash2,
} from "lucide-react-native";
import { useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { useHomeTownName } from "@/features/account/use-home-town";
import { signOutLocally, useMe } from "@/features/auth/session";
import { useOfflineStatus } from "@/features/offline/store";
import {
  useReputation,
  useReputationLabels,
} from "@/features/reputation/use-reputation";
import { useStaffRole } from "@/features/staff/step-up";
import { api, orpc } from "@/lib/api";
import { BrandMark } from "@/ui/brand";
import { Button } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { ListRow, ListSection } from "@/ui/list";
import { PersonAvatar } from "@/ui/people";
import { RankEmblem } from "@/ui/reputation";
import { Skeleton } from "@/ui/states";
import { Card } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";

/** Everything waiting for a staff decision; a refused call (step-up) just shows no number. */
function useStaffPending(enabled: boolean) {
  return useQuery({
    queryKey: ["staff", "pending-total"],
    queryFn: async () => {
      const counts = await api.moderation.counts();
      return Object.values(counts).reduce((sum, count) => sum + count, 0);
    },
    enabled,
    retry: false,
  });
}

export default function AccountScreen() {
  const t = useTranslations("account");
  const tr = useTranslations("reputation");
  const notificationSettings = useTranslations("notificationSettings");
  const ts = useTranslations("safety");
  const tu = useTranslations("safetyUi");
  const td = useTranslations("accountDeletion");
  const to = useTranslations("offline");
  const tg = useTranslations("gestion");
  const appearance = useTranslations("appearance");
  const offline = useOfflineStatus();
  const { colors } = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { me, signedIn, isPending } = useMe();
  const staffRole = useStaffRole();
  const town = useHomeTownName();
  const labels = useReputationLabels();
  const reputation = useReputation();
  const saved = useQuery({
    ...orpc.places.saved.queryOptions(),
    enabled: signedIn,
  });
  const passport = useQuery({
    ...orpc.passport.list.queryOptions({ input: { limit: 1 } }),
    enabled: signedIn,
  });
  const pending = useStaffPending(staffRole !== null);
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
      pending.refetch(),
    ]);
    setRefreshing(false);
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.grouped }}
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
      <Stack.Screen options={{ title: t("title") }} />
      {isPending ? (
        <View style={styles.skeletonCard}>
          <Skeleton width={58} height={58} rounded={29} />
          <View style={styles.skeletonText}>
            <Skeleton width={160} height={18} />
            <Skeleton width={110} height={14} />
          </View>
        </View>
      ) : signedIn && me?.kind === "member" ? (
        <Card
          onPress={() => router.push("/account/profile")}
          accessibilityLabel={me.displayName ?? t("profile")}
          testID="account-header"
          style={styles.profileCard}
        >
          <View style={styles.avatar}>
            <PersonAvatar name={me.displayName} image={me.image} size={58} />
            {reputation.data ? (
              <View style={styles.emblem}>
                <RankEmblem rank={reputation.data.rank} size={22} ring />
              </View>
            ) : null}
          </View>
          <View style={styles.profileText}>
            <Text variant="heading" numberOfLines={1}>
              {me.displayName ?? t("profile")}
            </Text>
            {reputation.data ? (
              <View style={styles.facts}>
                <Text variant="callout" weight="600" tone="accent">
                  {labels.rank(reputation.data.rank)}
                </Text>
                <View style={styles.fact}>
                  <Icon as={Star} size={14} color="accent" />
                  <Text variant="callout" weight="600" tone="accent">
                    {tr("points", { count: reputation.data.points })}
                  </Text>
                </View>
              </View>
            ) : town ? (
              <Text variant="callout" tone="tertiary">
                {town}
              </Text>
            ) : null}
          </View>
          <Icon as={ChevronRight} size={16} color="textDisabled" />
        </Card>
      ) : (
        <View
          style={[
            styles.hero,
            {
              backgroundColor: colors.groupedRow,
              borderColor: colors.hairline,
            },
          ]}
        >
          <BrandMark size={64} />
          <Text variant="title2" align="center">
            {t("signedOutTitle")}
          </Text>
          <Text tone="secondary" align="center">
            {t("signedOutBody")}
          </Text>
          <Button
            label={t("signIn")}
            onPress={() => router.push("/sign-in")}
            testID="account-sign-in"
            block
          />
        </View>
      )}

      {signedIn ? (
        <ListSection>
          <ListRow
            title={t("saved")}
            icon={Bookmark}
            value={saved.data ? String(saved.data.length) : undefined}
            onPress={() => router.push("/account/saved")}
          />
          <ListRow
            title={t("passport")}
            icon={Stamp}
            value={passport.data ? String(passport.data.total) : undefined}
            onPress={() => router.push("/account/passport")}
          />
        </ListSection>
      ) : null}

      {staffRole ? (
        <ListSection>
          <ListRow
            title={tg("title")}
            icon={ListChecks}
            badge={pending.data}
            onPress={() => router.push("/staff")}
            testID="account-gestion"
          />
        </ListSection>
      ) : null}

      <ListSection>
        {signedIn ? (
          <ListRow
            title={notificationSettings("title")}
            icon={Bell}
            onPress={() => router.push("/account/notifications")}
            testID="account-notifications"
          />
        ) : null}
        {signedIn ? (
          <ListRow
            title={ts("blocks.title")}
            subtitle={tu("blockedRowHint")}
            icon={EyeOff}
            onPress={() => router.push("/account/blocked")}
            testID="account-blocked"
          />
        ) : null}
        <ListRow
          title={to("rowTitle")}
          subtitle={to("rowHint")}
          value={offline.ready ? to("rowReadyValue") : undefined}
          icon={CloudDownload}
          onPress={() => router.push("/account/offline")}
          testID="account-offline"
        />
      </ListSection>

      <ListSection>
        <ListRow
          title={appearance("title")}
          icon={Palette}
          onPress={() => router.push("/account/appearance")}
          testID="account-appearance"
        />
        <ListRow
          title={t("privacy")}
          icon={ShieldCheck}
          onPress={() => router.push("/account/privacy")}
        />
        <ListRow
          title={t("aboutApp")}
          icon={Info}
          value={Application.nativeApplicationVersion ?? undefined}
          onPress={() => router.push("/account/about")}
        />
      </ListSection>

      {signedIn ? (
        <>
          <ListSection>
            <ListRow
              title={t("signOut")}
              icon={LogOut}
              destructive
              onPress={signOut}
              testID="account-sign-out"
            />
          </ListSection>
          <ListSection footer={td("rowHint")}>
            <ListRow
              title={td("rowTitle")}
              icon={Trash2}
              destructive
              onPress={() => router.push("/account/delete")}
              testID="account-delete"
            />
          </ListSection>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: space.md,
    gap: space.md,
    paddingBottom: space.xxl + space.xl,
  },
  skeletonCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md - 2,
    padding: space.md,
  },
  skeletonText: { gap: 8 },
  profileCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md - 2,
  },
  avatar: { width: 58, height: 58 },
  emblem: { position: "absolute", right: -2, bottom: -2 },
  profileText: { flex: 1, gap: 3 },
  facts: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md - 2,
    flexWrap: "wrap",
  },
  fact: { flexDirection: "row", alignItems: "center", gap: 4 },
  hero: {
    alignItems: "center",
    gap: space.sm + 4,
    padding: space.lg,
    borderRadius: radius.panel,
    borderWidth: StyleSheet.hairlineWidth,
  },
});

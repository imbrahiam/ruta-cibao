import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { Check, Copy, LogIn, Share2, UserRoundPlus } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { ScrollView, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { isNetworkError } from "@/features/offline/fallback";
import { ACTION_BAR_SPACE, ActionBar, PillButton } from "@/ui/button";
import { GlyphDisc } from "@/ui/category-badge";
import { SheetBar } from "@/ui/sheet-header";
import { ErrorStateView, Skeleton, StateView } from "@/ui/states";
import { Card } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";
import { JoinedPeople } from "./rewards-section";
import { hostEarned, useInvite } from "./use-reputation";

export function InviteHome() {
  const { colors } = useTheme();
  const t = useTranslations("reputation");
  const tc = useTranslations("common");
  const ta = useTranslations("account");
  const { signedIn, isPending } = useMe();
  const { reputation, message, query } = useInvite();
  const { bottom } = useSafeAreaInsets();
  const toast = useToast();
  const offline = query.fetchStatus === "paused";
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const copy = async () => {
    if (!reputation) return;
    try {
      await Clipboard.setStringAsync(reputation.invite.code);
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.show({ title: tc("errorTitle"), tone: "error" });
    }
  };

  return (
    <View style={[styles.page, { backgroundColor: colors.page }]}>
      <SheetBar title={t("inviteAction")} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingBottom: ACTION_BAR_SPACE + bottom + space.xxl },
        ]}
      >
        <GlyphDisc icon={UserRoundPlus} tint="brand" size={48} />
        <Text variant="headline" accessibilityRole="header">
          {t("inviteTitle")}
        </Text>
        <Text variant="lead">
          {reputation && hostEarned(reputation)
            ? t("invitePoints")
            : t("inviteBody")}
        </Text>
        {reputation && message ? (
          <>
            <Card style={styles.code}>
              <Text variant="label" tone="secondary">
                {t("codeLabel")}
              </Text>
              <Text variant="figureSm" numberOfLines={1}>
                {reputation.invite.code}
              </Text>
              <PillButton
                label={copied ? t("codeCopied") : t("copyCode")}
                icon={copied ? Check : Copy}
                kind="quiet"
                fill={false}
                compact
                haptic="selection"
                onPress={() => void copy()}
              />
            </Card>
            <JoinedPeople invite={reputation.invite} centered />
          </>
        ) : isPending || (signedIn && query.isPending && !offline) ? (
          <Skeleton height={148} rounded={radius.card} />
        ) : signedIn ? (
          <ErrorStateView
            offline={offline || isNetworkError(query.error)}
            onRetry={() => void query.refetch()}
          />
        ) : (
          <StateView icon={LogIn} title={ta("signedOutTitle")} />
        )}
      </ScrollView>
      {message ? (
        <ActionBar
          secondary={
            <PillButton
              label={t("chooseContacts")}
              icon={UserRoundPlus}
              kind="quiet"
              onPress={() => router.push("/account/invite-contacts")}
            />
          }
        >
          <PillButton
            label={t("shareLink")}
            icon={Share2}
            onPress={() =>
              void Share.share({ message }).catch(() =>
                toast.show({ title: tc("errorTitle"), tone: "error" }),
              )
            }
          />
        </ActionBar>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { gap: space.md, padding: space.gutter },
  code: { alignItems: "flex-start", gap: space.xs },
});

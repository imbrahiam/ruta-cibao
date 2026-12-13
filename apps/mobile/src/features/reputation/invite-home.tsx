import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { isNetworkError } from "@/features/offline/fallback";
import { ACTION_BAR_SPACE, ActionBar, PillButton } from "@/ui/button";
import { GlyphDisc } from "@/ui/category-badge";
import { SheetBar, SheetBody } from "@/ui/sheet-header";
import { ErrorStateView, Reveal, Skeleton, StateView } from "@/ui/states";
import { Card } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { metrics, radius, space, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";
import { JoinedPeople } from "./joined-people";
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
      <SheetBody>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          refreshControl={
            signedIn ? (
              <RefreshControl
                refreshing={query.isRefetching}
                onRefresh={() => void query.refetch()}
                tintColor={colors.accentInk}
              />
            ) : undefined
          }
          contentContainerStyle={[
            styles.content,
            { paddingBottom: ACTION_BAR_SPACE + bottom + space.xxl },
          ]}
        >
          <GlyphDisc icon="userPlus" tint="brand" size={48} />
          <Text variant="headline" accessibilityRole="header">
            {t("inviteTitle")}
          </Text>
          <Text variant="lead">
            {reputation && hostEarned(reputation)
              ? t("invitePoints")
              : t("inviteBody")}
          </Text>
          {reputation && message ? (
            <Reveal style={styles.reveal}>
              <Card style={styles.code}>
                <Text variant="label" tone="secondary">
                  {t("codeLabel")}
                </Text>
                <Text
                  variant="figureSm"
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.6}
                  style={styles.codeText}
                >
                  {reputation.invite.code}
                </Text>
                <PillButton
                  label={copied ? t("codeCopied") : t("copyCode")}
                  icon={copied ? "check" : "copy"}
                  accessibilityHint={copied ? t("codeCopied") : undefined}
                  kind="tonal"
                  fill={false}
                  compact
                  haptic="selection"
                  onPress={() => void copy()}
                  testID="invite-copy"
                />
              </Card>
              <JoinedPeople invite={reputation.invite} showEmpty />
            </Reveal>
          ) : isPending || (signedIn && query.isPending && !offline) ? (
            <View accessibilityLabel={tc("loading")} style={styles.reveal}>
              <Card style={styles.code}>
                <Skeleton width="30%" height={16} />
                <Skeleton width="60%" height={40} rounded={radius.sm} />
                <Skeleton width={120} height={40} rounded={radius.pill} />
              </Card>
              <Skeleton width="50%" height={26} rounded={radius.pill} />
            </View>
          ) : signedIn ? (
            <ErrorStateView
              layout="inline"
              offline={offline || isNetworkError(query.error)}
              onRetry={() => void query.refetch()}
            />
          ) : (
            <StateView
              icon="logIn"
              title={ta("signedOutTitle")}
              body={ta("signedOutBody")}
              action={{
                label: ta("signIn"),
                icon: "logIn",
                onPress: () => router.push("/sign-in"),
              }}
            />
          )}
        </ScrollView>
        {message ? (
          <ActionBar
            secondary={
              <PillButton
                label={t("chooseContacts")}
                icon="userPlus"
                kind="quiet"
                onPress={() => router.push("/account/invite-contacts")}
              />
            }
          >
            <PillButton
              label={t("shareLink")}
              icon="share"
              onPress={() =>
                void Share.share({ message }).catch(() =>
                  toast.show({ title: tc("errorTitle"), tone: "error" }),
                )
              }
            />
          </ActionBar>
        ) : null}
      </SheetBody>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: {
    width: "100%",
    maxWidth: metrics.readable,
    alignSelf: "center",
    gap: space.md,
    padding: space.gutter,
  },
  reveal: { gap: space.md },
  code: { alignItems: "flex-start", gap: space.xs },
  codeText: { alignSelf: "stretch" },
});

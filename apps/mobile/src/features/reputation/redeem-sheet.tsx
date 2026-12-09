import { ORPCError } from "@orpc/client";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { BadgeCheck, CircleAlert } from "lucide-react-native";
import { useRef, useState } from "react";
import { Platform, StyleSheet, TextInput, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useTranslations } from "use-intl";
import { isNetworkError } from "@/features/offline/fallback";
import { api, orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { PillButton } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { PersonAvatar } from "@/ui/people";
import { haptic } from "@/ui/pressable";
import { SheetHeader } from "@/ui/sheet-header";
import { Text } from "@/ui/text";
import { radius, space, type, useTheme } from "@/ui/theme";

const CODE = /^[0-9A-F]{8}$/;

type Failure =
  | "errorInvalidCode"
  | "errorUnknownCode"
  | "errorOwnCode"
  | "errorAlreadyRedeemed"
  | "rateLimited"
  | "failed";

function failureOf(error: unknown): Failure {
  if (error instanceof ORPCError) {
    const reason = (error.data as { reason?: string } | undefined)?.reason;
    if (reason === "own_code") return "errorOwnCode";
    if (reason === "unknown_code" || error.status === 404)
      return "errorUnknownCode";
    if (reason === "already_redeemed" || error.status === 409)
      return "errorAlreadyRedeemed";
    if (error.status === 429) return "rateLimited";
    if (error.status === 400) return "errorInvalidCode";
  }
  return "failed";
}

/**
 * Entering who invited you: one field, checked on the phone first, answered in
 * place, and the inviter thanked by name.
 */
export function RedeemSheet() {
  const { colors } = useTheme();
  const t = useTranslations("reputation");
  const tc = useTranslations("common");
  const ts = useTranslations("signIn");
  const queryClient = useQueryClient();
  const [code, setCode] = useState("");
  const [focused, setFocused] = useState(false);
  const [working, setWorking] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [inviter, setInviter] = useState<string | null>(null);
  const attempt = useRef(requestId());

  const submit = async () => {
    if (working) return;
    const clean = code.trim().toUpperCase();
    if (!CODE.test(clean)) {
      setFailure("errorInvalidCode");
      return;
    }
    setWorking(true);
    setFailure(null);
    try {
      const result = await api.reputation.redeemInvite({
        requestId: attempt.current,
        code: clean,
      });
      haptic("success");
      setInviter(result.inviterName);
      await queryClient.invalidateQueries({
        queryKey: orpc.reputation.get.queryKey(),
      });
    } catch (error) {
      haptic("error");
      setFailure(isNetworkError(error) ? "failed" : failureOf(error));
    } finally {
      setWorking(false);
    }
  };

  const failureText = failure
    ? failure === "rateLimited"
      ? ts("rateLimited")
      : failure === "failed"
        ? tc("errorTitle")
        : t(failure)
    : null;

  return (
    <KeyboardAwareScrollView
      bottomOffset={24}
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: colors.grouped }}
      contentContainerStyle={styles.content}
    >
      <SheetHeader title={t("haveCode")} />
      {inviter ? (
        <View style={styles.done}>
          <View>
            <PersonAvatar name={inviter} size={76} />
            <View style={[styles.seal, { backgroundColor: colors.accent }]}>
              <Icon as={BadgeCheck} size={20} color="onAccent" />
            </View>
          </View>
          <View style={styles.doneName}>
            <Text variant="callout" tone="tertiary" align="center">
              {t("invitedBy")}
            </Text>
            <Text variant="title" align="center">
              {inviter}
            </Text>
          </View>
          <Text tone="secondary" align="center">
            {t("redeemedThanks", { name: inviter })}
          </Text>
          <PillButton label={tc("close")} onPress={() => router.back()} />
        </View>
      ) : (
        <View style={styles.form}>
          <Text variant="title">{t("redeemTitle")}</Text>
          <Text tone="secondary">{t("redeemBody")}</Text>
          <TextInput
            value={code}
            onChangeText={(value) => {
              setCode(
                value
                  .toUpperCase()
                  .replace(/[^0-9A-Z]/g, "")
                  .slice(0, 8),
              );
              setFailure(null);
            }}
            placeholder={t("redeemPlaceholder")}
            placeholderTextColor={colors.textTertiary}
            autoCapitalize="characters"
            autoCorrect={false}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={() => void submit()}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            accessibilityLabel={t("redeemPlaceholder")}
            selectionColor={colors.accentInk}
            style={[
              styles.input,
              {
                color: colors.text,
                backgroundColor: colors.paper2,
                borderColor: failure
                  ? colors.danger
                  : focused
                    ? colors.accentInk
                    : "transparent",
              },
            ]}
          />
          {failureText ? (
            <View style={styles.failure} accessibilityLiveRegion="polite">
              <Icon as={CircleAlert} size={18} color="dangerInk" />
              <Text variant="callout" tone="danger" style={styles.failureText}>
                {failureText}
              </Text>
            </View>
          ) : null}
          <PillButton
            label={t("redeemAction")}
            loading={working}
            disabled={code.length < 8}
            onPress={() => void submit()}
          />
        </View>
      )}
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: space.gutter,
    paddingTop: space.lg,
    paddingBottom: space.xl,
    gap: space.md,
  },
  form: { gap: space.md - 2 },
  input: {
    ...type.title,
    height: 56,
    paddingHorizontal: 16,
    borderRadius: radius.input,
    borderCurve: "continuous",
    borderWidth: 1.5,
    letterSpacing: 3,
    fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }),
  },
  failure: { flexDirection: "row", alignItems: "center", gap: space.sm },
  failureText: { flexShrink: 1 },
  done: { alignItems: "center", gap: space.md },
  doneName: { gap: 2, alignItems: "center" },
  seal: {
    position: "absolute",
    right: -6,
    bottom: -6,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
});

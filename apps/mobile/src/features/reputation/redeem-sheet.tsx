import { ORPCError } from "@orpc/client";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { BadgeCheck, Ticket, X } from "lucide-react-native";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { isNetworkError } from "@/features/offline/fallback";
import { createSessionApiClient, orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { ACTION_BAR_SPACE, ActionBar, PillButton } from "@/ui/button";
import { Field } from "@/ui/field";
import { Icon } from "@/ui/icon";
import { PersonAvatar } from "@/ui/people";
import { haptic } from "@/ui/pressable";
import { SheetBar } from "@/ui/sheet-header";
import { Text } from "@/ui/text";
import { space, useTheme } from "@/ui/theme";
import { sheetContent } from "./sheet-style";
import { useReputation } from "./use-reputation";

const CODE = /^[0-9A-F]{8}$/;

type Failure =
  | "errorInvalidCode"
  | "errorUnknownCode"
  | "errorOwnCode"
  | "errorAlreadyRedeemed"
  | "rateLimited"
  | "offline"
  | "failed";

function failureOf(error: unknown): Failure {
  if (error instanceof ORPCError) {
    const reason = (error.data as { reason?: string } | undefined)?.reason;
    if (reason === "own_code") return "errorOwnCode";
    if (reason === "unknown_code" || error.code === "NOT_FOUND")
      return "errorUnknownCode";
    if (reason === "already_redeemed" || error.code === "CONFLICT")
      return "errorAlreadyRedeemed";
    if (error.code === "TOO_MANY_REQUESTS") return "rateLimited";
    if (error.code === "BAD_REQUEST") return "errorInvalidCode";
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
  const { me } = useMe();
  const { data: reputation } = useReputation();
  const [code, setCode] = useState("");
  const { bottom } = useSafeAreaInsets();
  const [working, setWorking] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [inviter, setInviter] = useState<string | null>(null);
  const inFlight = useRef(false);
  const attempt = useRef<{ code: string; id: string } | null>(null);

  const submit = async () => {
    const userId = me?.kind === "member" ? me.userId : null;
    if (!userId || inFlight.current) return;
    const clean = code.trim().toUpperCase();
    if (!CODE.test(clean)) {
      setFailure("errorInvalidCode");
      return;
    }
    inFlight.current = true;
    const id =
      attempt.current?.code === clean ? attempt.current.id : requestId();
    attempt.current = { code: clean, id };
    setWorking(true);
    setFailure(null);
    try {
      const client = createSessionApiClient(() => ({
        "x-expected-user-id": userId,
      }));
      const result = await client.reputation.redeemInvite({
        requestId: id,
        code: clean,
      });
      haptic("success");
      setInviter(result.inviterName);
      await queryClient.invalidateQueries({
        queryKey: orpc.reputation.get.queryKey(),
      });
    } catch (error) {
      haptic("error");
      setFailure(isNetworkError(error) ? "offline" : failureOf(error));
    } finally {
      inFlight.current = false;
      setWorking(false);
    }
  };

  const failureText = failure
    ? failure === "rateLimited"
      ? ts("rateLimited")
      : failure === "failed"
        ? tc("errorTitle")
        : failure === "offline"
          ? tc("offlineBody")
          : t(failure)
    : null;

  return (
    <View style={[styles.page, { backgroundColor: colors.page }]}>
      <SheetBar title={t("haveCode")} />
      <KeyboardAwareScrollView
        bottomOffset={ACTION_BAR_SPACE}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          sheetContent,
          { paddingBottom: ACTION_BAR_SPACE + bottom },
        ]}
      >
        {inviter ? (
          <View style={styles.done}>
            <View>
              <PersonAvatar
                name={inviter}
                image={reputation?.invite.invitedBy?.image}
                size={76}
              />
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
          </View>
        ) : (
          <View style={styles.form}>
            <Text variant="headline" accessibilityRole="header">
              {t("redeemTitle")}
            </Text>
            <Text variant="lead">{t("redeemBody")}</Text>
            <Field
              label={t("redeemPlaceholder")}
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
              error={failureText ?? undefined}
              autoCapitalize="characters"
              autoCorrect={false}
              autoFocus
              editable={!working}
              returnKeyType="done"
              onSubmitEditing={() => void submit()}
            />
          </View>
        )}
      </KeyboardAwareScrollView>
      <ActionBar>
        {inviter ? (
          <PillButton
            label={tc("close")}
            icon={X}
            onPress={() => router.back()}
          />
        ) : (
          <PillButton
            label={t("redeemAction")}
            icon={Ticket}
            loading={working}
            disabled={me?.kind !== "member" || code.length < 8}
            onPress={() => void submit()}
          />
        )}
      </ActionBar>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  form: { gap: space.md },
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

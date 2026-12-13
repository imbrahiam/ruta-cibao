import { ORPCError } from "@orpc/client";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { transportProblem } from "@/features/offline/transport";
import { createSessionApiClient, orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import {
  ACTION_BAR_SPACE,
  ActionBar,
  ActionBarHeightProvider,
  FormMissingProvider,
  PillButton,
  useActionBarRest,
} from "@/ui/button";
import { Field } from "@/ui/field";
import { PersonAvatar } from "@/ui/people";
import { haptic } from "@/ui/pressable";
import { useScrollEdge } from "@/ui/scroll-edge";
import { SheetBar, SheetBody } from "@/ui/sheet-header";
import { ErrorStateView } from "@/ui/states";
import { SuccessMark } from "@/ui/success-mark";
import { Text } from "@/ui/text";
import { space, type, useTheme } from "@/ui/theme";
import { sheetContent } from "./sheet-style";
import { useReputation } from "./use-reputation";

/** Room kept under the focused field for its message line. */
const HELPER_LINE = type.callout.lineHeight + space.sm;

const CODE = /^[0-9A-F]{8}$/;

type Failure =
  | "errorInvalidCode"
  | "errorUnknownCode"
  | "errorOwnCode"
  | "errorAlreadyRedeemed"
  | "rateLimited"
  | "offline"
  | "serverDown"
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
  const barRest = useActionBarRest();
  // The bar's real height, "Falta" line included, so the field's message
  // ends above it with the keyboard up.
  const [bar, setBar] = useState(ACTION_BAR_SPACE + bottom);
  const edge = useScrollEdge();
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
      setInviter(result.inviterName);
      await queryClient.invalidateQueries({
        queryKey: orpc.reputation.get.queryKey(),
      });
    } catch (error) {
      haptic("error");
      setFailure((await transportProblem(error)) ?? failureOf(error));
    } finally {
      inFlight.current = false;
      setWorking(false);
    }
  };

  // No answer from the server is a state to retry, not a problem with the code.
  const unanswered =
    failure === "offline" || failure === "serverDown" || failure === "failed";
  const failureText =
    failure && !unanswered
      ? failure === "rateLimited"
        ? ts("rateLimited")
        : t(failure)
      : null;

  return (
    <View style={[styles.page, { backgroundColor: colors.page }]}>
      <SheetBar
        title={t("haveCode")}
        scrolled={edge.scrolled}
        edgeColor={colors.page}
      />
      <SheetBody>
        <KeyboardAwareScrollView
          bottomOffset={bar - barRest + space.md + HELPER_LINE}
          keyboardShouldPersistTaps="handled"
          onScroll={edge.onScroll}
          scrollEventThrottle={16}
          contentContainerStyle={[
            sheetContent,
            { paddingBottom: bar + space.md },
          ]}
        >
          {inviter ? (
            <View style={styles.done}>
              <SuccessMark />
              <PersonAvatar
                name={inviter}
                image={reputation?.invite.invitedBy?.image}
                size={64}
              />
              <View style={styles.doneName}>
                <Text variant="callout" tone="secondary" align="center">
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
              {unanswered ? (
                <ErrorStateView
                  layout="inline"
                  offline={failure !== "failed"}
                  onRetry={() => void submit()}
                />
              ) : null}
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
        <ActionBarHeightProvider value={setBar}>
          <FormMissingProvider
            value={
              code.length < 8
                ? [t("redeemCharsLeft", { count: 8 - code.length })]
                : []
            }
          >
            <ActionBar>
              {inviter ? (
                <PillButton
                  label={tc("close")}
                  icon="close"
                  onPress={() => router.back()}
                />
              ) : (
                <PillButton
                  label={unanswered ? tc("retry") : t("redeemAction")}
                  icon={unanswered ? "rotate" : "ticket"}
                  haptic="light"
                  loading={working}
                  disabled={me?.kind !== "member" || code.length < 8}
                  onPress={() => void submit()}
                />
              )}
            </ActionBar>
          </FormMissingProvider>
        </ActionBarHeightProvider>
      </SheetBody>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  form: { gap: space.md },
  done: { alignItems: "center", gap: space.md },
  doneName: { gap: space.xxs, alignItems: "center" },
});

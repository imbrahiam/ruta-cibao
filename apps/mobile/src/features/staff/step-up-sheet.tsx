import { ORPCError } from "@orpc/client";
import { router, useNavigation } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { transportProblem } from "@/features/offline/transport";
import { api } from "@/lib/api";
import { authClient } from "@/lib/auth";
import { ACTION_BAR_SPACE, ActionBar, PillButton } from "@/ui/button";
import { Field, OtpInput } from "@/ui/field";
import { Icon } from "@/ui/icon";
import { haptic } from "@/ui/pressable";
import { SheetBar } from "@/ui/sheet-header";
import { SuccessMark } from "@/ui/success-mark";
import { Text } from "@/ui/text";
import { space, useTheme } from "@/ui/theme";
import {
  markStepUpFresh,
  settleStepUp,
  useStepUpPrompt,
} from "./step-up-store";

type Failure = "invalid" | "offline" | "serverDown" | "rateLimited";

const RECOVERY_MIN = 6;
/** How long the success mark stays before the sheet closes. */
const DONE_HOLD = 900;

export function StepUpSheet() {
  const t = useTranslations("gestion");
  const tc = useTranslations("common");
  const ts = useTranslations("signIn");
  const { colors } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const live = useStepUpPrompt();
  // The store clears the prompt the moment it settles; the sheet keeps the last
  // one so it never renders empty while it closes.
  const [shown, setShown] = useState(live);
  if (live && live !== shown) setShown(live);
  const prompt = live ?? shown;
  const navigation = useNavigation();
  const [recovery, setRecovery] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const inFlight = useRef(false);
  const mounted = useRef(false);

  // Leaving the sheet any other way (swipe, close) drops what was waiting. The
  // check runs a tick later so a development remount does not count as leaving.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      setTimeout(() => {
        if (!mounted.current && prompt) settleStepUp(prompt, false);
      }, 0);
    };
  }, [prompt]);

  // Opened with nothing to verify (a stale link): leave, showing the bar meanwhile.
  useEffect(() => {
    if (prompt || done) return;
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, [prompt, done]);

  const verify = async (value: string, asRecovery: boolean) => {
    if (!prompt || inFlight.current) return;
    const clean = value.trim();
    const valid = asRecovery
      ? clean.length >= RECOVERY_MIN && clean.length <= 32
      : /^\d{6}$/.test(clean);
    if (!valid) {
      setFailure("invalid");
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setFailure(null);
    try {
      if (prompt.session !== (await authClient.getCookie())) {
        router.back();
        settleStepUp(prompt, false);
        return;
      }
      const grant = asRecovery
        ? await api.staff.verifyRecoveryCode({ code: clean })
        : await api.staff.verifyTotp({ code: clean });
      if (!mounted.current || !navigation.isFocused()) return;
      const sameSession = prompt.session === (await authClient.getCookie());
      if (!mounted.current || !navigation.isFocused()) return;
      if (!sameSession) {
        router.back();
        settleStepUp(prompt, false);
        return;
      }
      markStepUpFresh(prompt.session, grant.verifiedUntil);
      // The parked request replays now; the sheet shows the mark, then closes.
      setDone(true);
      settleStepUp(prompt, true);
      setTimeout(() => {
        if (mounted.current) router.back();
      }, DONE_HOLD);
    } catch (error) {
      if (!mounted.current) return;
      haptic("error");
      const problem = await transportProblem(error);
      if (!mounted.current) return;
      setFailure(
        problem ??
          (error instanceof ORPCError && error.code === "TOO_MANY_REQUESTS"
            ? "rateLimited"
            : "invalid"),
      );
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const failureText =
    failure === "offline"
      ? tc("offlineBody")
      : failure === "serverDown"
        ? tc("serverDownBody")
        : failure === "rateLimited"
          ? ts("rateLimited")
          : failure
            ? t("stepUpInvalid")
            : null;

  if (done) {
    return (
      <View
        style={[styles.page, styles.done, { backgroundColor: colors.page }]}
      >
        <SuccessMark />
        <Text variant="headline" accessibilityRole="header">
          {t("stepUpDone")}
        </Text>
      </View>
    );
  }
  if (!prompt) {
    return (
      <View style={[styles.page, { backgroundColor: colors.page }]}>
        <SheetBar title={t("stepUpTitle")} />
      </View>
    );
  }

  return (
    <View style={[styles.page, { backgroundColor: colors.page }]}>
      <SheetBar title={t("stepUpTitle")} />
      <KeyboardAwareScrollView
        bottomOffset={ACTION_BAR_SPACE}
        contentContainerStyle={[
          styles.sheet,
          { paddingBottom: ACTION_BAR_SPACE + bottom },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {prompt.mode === "enroll" ? (
          <View style={styles.body}>
            <Icon name="shieldCheck" size={48} color="accentInk" />
            <Text variant="lead">{t("enrollOnWeb")}</Text>
          </View>
        ) : (
          <View style={styles.body}>
            <Text variant="headline" accessibilityRole="header">
              {recovery ? t("recoveryCode") : t("totpCode")}
            </Text>
            <Text variant="lead">{t("stepUpBody")}</Text>
            {recovery ? (
              <Field
                label={t("recoveryCode")}
                value={code}
                onChangeText={(value) => {
                  setCode(value);
                  setFailure(null);
                }}
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={32}
                editable={!busy}
                returnKeyType="done"
                onSubmitEditing={() => void verify(code, true)}
                testID="step-up-recovery"
              />
            ) : (
              <OtpInput
                label={t("totpCode")}
                value={code}
                error={failure !== null}
                autoFocus
                onChange={(value) => {
                  if (inFlight.current) return;
                  setCode(value);
                  setFailure(null);
                  if (value.length === 6) void verify(value, false);
                }}
                testID="step-up-code"
              />
            )}
            {failureText ? (
              <View style={styles.failure} accessibilityLiveRegion="polite">
                <Icon name="alertCircle" size={18} color="dangerInk" />
                <Text
                  variant="callout"
                  tone="danger"
                  style={styles.failureText}
                >
                  {failureText}
                </Text>
              </View>
            ) : null}
            <PillButton
              label={recovery ? t("useAuthenticator") : t("useRecovery")}
              icon={recovery ? "smartphone" : "key"}
              kind="quiet"
              disabled={busy}
              onPress={() => {
                setCode("");
                setFailure(null);
                setRecovery(!recovery);
              }}
            />
          </View>
        )}
      </KeyboardAwareScrollView>
      <ActionBar>
        {prompt.mode === "enroll" ? (
          <PillButton
            label={tc("close")}
            icon="close"
            kind="quiet"
            onPress={() => router.back()}
          />
        ) : (
          <PillButton
            label={tc("continue")}
            icon="shieldCheck"
            loading={busy}
            disabled={
              recovery ? code.trim().length < RECOVERY_MIN : code.length !== 6
            }
            onPress={() => void verify(code, recovery)}
          />
        )}
      </ActionBar>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  sheet: { padding: space.gutter },
  body: { gap: space.md },
  done: { alignItems: "center", justifyContent: "center", gap: space.md },
  failure: { flexDirection: "row", alignItems: "center", gap: space.sm },
  failureText: { flexShrink: 1 },
});

import { ORPCError } from "@orpc/client";
import { router, useNavigation } from "expo-router";
import { CircleAlert, KeyRound, ShieldCheck } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useTranslations } from "use-intl";
import { isNetworkError } from "@/features/offline/fallback";
import { api } from "@/lib/api";
import { authClient } from "@/lib/auth";
import { PillButton } from "@/ui/button";
import { Field, OtpInput } from "@/ui/field";
import { Icon } from "@/ui/icon";
import { haptic } from "@/ui/pressable";
import { SheetHeader } from "@/ui/sheet-header";
import { Text } from "@/ui/text";
import { space, useTheme } from "@/ui/theme";
import {
  markStepUpFresh,
  settleStepUp,
  useStepUpPrompt,
} from "./step-up-store";

type Failure = "invalid" | "offline" | "rateLimited";

const RECOVERY_MIN = 6;

/**
 * The staff second factor: six digits from the authenticator app (checked as
 * soon as the sixth is typed) or, instead, a recovery code. Passing it releases
 * every staff action that was waiting; dismissing the sheet drops them.
 */
export function StepUpSheet() {
  const t = useTranslations("gestion");
  const tc = useTranslations("common");
  const ts = useTranslations("signIn");
  const { colors } = useTheme();
  const prompt = useStepUpPrompt();
  const navigation = useNavigation();
  const [recovery, setRecovery] = useState(false);
  const [code, setCode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [busy, setBusy] = useState(false);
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
      if (sameSession) {
        markStepUpFresh(prompt.session, grant.verifiedUntil);
        haptic("success");
      }
      router.back();
      settleStepUp(prompt, sameSession);
    } catch (error) {
      if (!mounted.current) return;
      haptic("error");
      setFailure(
        isNetworkError(error)
          ? "offline"
          : error instanceof ORPCError && error.code === "TOO_MANY_REQUESTS"
            ? "rateLimited"
            : "invalid",
      );
      setCode("");
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const failureText =
    failure === "offline"
      ? tc("offlineBody")
      : failure === "rateLimited"
        ? ts("rateLimited")
        : failure
          ? t("stepUpInvalid")
          : null;

  if (!prompt) return null;

  return (
    <KeyboardAwareScrollView
      style={{ backgroundColor: colors.grouped }}
      contentContainerStyle={styles.sheet}
      keyboardShouldPersistTaps="handled"
    >
      <SheetHeader title={t("stepUpTitle")} />
      {prompt.mode === "enroll" ? (
        <View style={styles.enroll}>
          <Icon as={ShieldCheck} size={32} strokeWidth={1.5} color="accent" />
          <Text tone="secondary">{t("enrollOnWeb")}</Text>
          <PillButton
            label={tc("close")}
            kind="quiet"
            onPress={() => router.back()}
          />
        </View>
      ) : (
        <View style={styles.body}>
          <Text tone="secondary">{t("stepUpBody")}</Text>
          <View style={[styles.entry, busy && styles.busy]}>
            {recovery ? (
              <>
                <Field
                  label={t("recoveryCode")}
                  value={recoveryCode}
                  onChangeText={(value) => {
                    setRecoveryCode(value);
                    setFailure(null);
                  }}
                  autoCapitalize="none"
                  autoCorrect={false}
                  maxLength={32}
                  editable={!busy}
                  returnKeyType="done"
                  onSubmitEditing={() => void verify(recoveryCode, true)}
                  testID="step-up-recovery"
                />
                <PillButton
                  label={tc("continue")}
                  icon={KeyRound}
                  loading={busy}
                  disabled={recoveryCode.trim().length < RECOVERY_MIN}
                  onPress={() => void verify(recoveryCode, true)}
                />
              </>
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
          </View>
          {failureText ? (
            <View style={styles.failure} accessibilityLiveRegion="polite">
              <Icon as={CircleAlert} size={18} color="dangerInk" />
              <Text variant="callout" tone="danger" style={styles.failureText}>
                {failureText}
              </Text>
            </View>
          ) : null}
          <PillButton
            label={recovery ? t("useAuthenticator") : t("useRecovery")}
            kind="outline"
            compact
            fill={false}
            disabled={busy}
            onPress={() => {
              setCode("");
              setRecoveryCode("");
              setFailure(null);
              setRecovery(!recovery);
            }}
          />
        </View>
      )}
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  sheet: {
    padding: space.gutter,
    paddingTop: space.lg,
    paddingBottom: space.xl,
    gap: space.md,
  },
  body: { gap: space.md, alignItems: "flex-start" },
  entry: { alignSelf: "stretch", gap: space.md },
  busy: { opacity: 0.5 },
  enroll: { gap: space.md, alignItems: "flex-start" },
  failure: { flexDirection: "row", alignItems: "center", gap: space.sm },
  failureText: { flexShrink: 1 },
});

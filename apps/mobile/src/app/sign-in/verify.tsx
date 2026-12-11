import { formatPhone } from "@ruta/shared/phone";
import { router, useLocalSearchParams, usePreventRemove } from "expo-router";
import { useCallback, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import {
  markCodeSpent,
  requestCode,
  type SignInMethod,
  useCodeState,
} from "@/features/auth/code-requests";
import { type SignInErrorKey, signInErrorKey } from "@/features/auth/errors";
import { closeSignIn, needsName } from "@/features/auth/session";
import { transportProblem } from "@/features/offline/transport";
import { api } from "@/lib/api";
import { authClient } from "@/lib/auth";
import { queryClient } from "@/lib/query";
import { ActionBar, PillButton } from "@/ui/button";
import { OtpInput } from "@/ui/field";
import { FormStep } from "@/ui/form-step";
import { Icon } from "@/ui/icon";
import { haptic } from "@/ui/pressable";
import { Text } from "@/ui/text";
import { space } from "@/ui/theme";
import { useToast } from "@/ui/toast";

export default function VerifyScreen() {
  const t = useTranslations("signIn");
  const tc = useTranslations("common");
  const toast = useToast();
  const { method, destination } = useLocalSearchParams<{
    method: SignInMethod;
    destination: string;
  }>();
  const [code, setCode] = useState("");
  const [error, setError] = useState<SignInErrorKey | null>(null);
  // The code the server refused: Confirmar waits for a digit to change.
  const [rejected, setRejected] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const { waitSeconds: wait } = useCodeState(method, destination);

  // Going back mid-check would drop a code that is already being verified.
  usePreventRemove(verifying, () => undefined);

  const shown =
    method === "phone" ? `+1 ${formatPhone(destination)}` : destination;

  const verify = useCallback(
    async (otp: string) => {
      setVerifying(true);
      setError(null);
      const check = () =>
        method === "phone"
          ? authClient.phoneNumber.verify({
              phoneNumber: destination,
              code: otp,
            })
          : authClient.signIn.emailOtp({ email: destination, otp });
      let result: Awaited<ReturnType<typeof check>>;
      try {
        result = await check();
      } catch (caught) {
        // expected: no answer. The code is still good; let them try again.
        const problem = await transportProblem(caught);
        toast.show(
          problem === "offline"
            ? { title: tc("offline"), body: tc("offlineBody"), tone: "error" }
            : {
                title: tc("serverDown"),
                body: tc("serverDownBody"),
                tone: "error",
              },
        );
        return;
      } finally {
        // Always release the screen: a stuck check must never trap the person.
        setVerifying(false);
      }
      if (result.error) {
        void haptic("error"); // the shake's tick: no toast follows
        const reason = signInErrorKey(result.error);
        // A spent code frees the address to ask for a new one.
        if (reason === "codeExpired" || reason === "tooManyAttempts") {
          markCodeSpent(method, destination);
        }
        setError(reason);
        setRejected(otp);
        return;
      }
      markCodeSpent(method, destination);
      await queryClient.invalidateQueries();
      // A new account has a blank name; the app does not go on until it has one.
      const me = await api.me.get().catch(() => null);
      if (me && needsName(me)) {
        router.replace("/sign-in/profile");
        return;
      }
      closeSignIn();
      toast.show({ title: t("welcome") });
    },
    [destination, method, t, tc, toast],
  );

  const resend = async () => {
    setError(null);
    const result = await requestCode(method, destination);
    if (!result.ok) return setError(result.error);
    toast.show({ title: t("resent"), tone: "info" });
  };

  const shownError =
    error && !(error === "rateLimited" && wait === 0) ? t(error) : undefined;

  return (
    <FormStep
      title={t("verifyTitle")}
      lead={t("verifyLede", { destination: shown })}
      busy={verifying}
      exit="back"
      onExit={() => router.back()}
      actions={
        <ActionBar>
          <PillButton
            testID="sign-in-verify"
            label={t("verify")}
            onPress={() => void verify(code)}
            disabled={code.length !== 6 || code === rejected}
          />
        </ActionBar>
      }
    >
      <View style={styles.field}>
        <OtpInput
          testID="sign-in-code"
          label={t("codeLabel")}
          value={code}
          error={shownError}
          autoFocus
          onChange={(next) => {
            setCode(next);
            if (error) setError(null);
            if (next.length === 6 && !verifying) void verify(next);
          }}
        />
        {wait > 0 ? (
          <View
            style={styles.countdown}
            accessible
            accessibilityLabel={t("resendIn", { seconds: wait })}
          >
            <Icon name="clock" size={18} color="textSecondary" />
            <Text weight="600" tone="secondary" tabular>
              {t("resendIn", { seconds: wait })}
            </Text>
          </View>
        ) : (
          <PillButton
            label={t("resend")}
            icon="rotateCcw"
            kind="quiet"
            compact
            fill={false}
            onPress={resend}
          />
        )}
      </View>
    </FormStep>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.md },
  countdown: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    minHeight: 44,
  },
});

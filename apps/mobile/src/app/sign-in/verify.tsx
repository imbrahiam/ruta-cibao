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
import { api } from "@/lib/api";
import { authClient } from "@/lib/auth";
import { queryClient } from "@/lib/query";
import { ActionBar, PillButton } from "@/ui/button";
import { SegmentedField } from "@/ui/field";
import { FormStep } from "@/ui/form-step";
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
      } catch {
        // expected: no network. The code is still good; let them try again.
        void haptic("error");
        toast.show({ title: tc("offline"), tone: "error" });
        return;
      } finally {
        // Always release the screen: a stuck check must never trap the person.
        setVerifying(false);
      }
      if (result.error) {
        void haptic("error");
        setCode("");
        const reason = signInErrorKey(result.error);
        // A spent code frees the address to ask for a new one.
        if (reason === "codeExpired" || reason === "tooManyAttempts") {
          markCodeSpent(method, destination);
        }
        setError(reason);
        return;
      }
      markCodeSpent(method, destination);
      void haptic("success");
      await queryClient.invalidateQueries();
      toast.show({ title: t("welcome") });
      // A new account has a blank name; the app does not go on until it has one.
      const me = await api.me.get().catch(() => null);
      if (me && needsName(me)) {
        router.replace("/sign-in/profile");
        return;
      }
      closeSignIn();
    },
    [destination, method, t, tc, toast],
  );

  const resend = async () => {
    setError(null);
    const result = await requestCode(method, destination);
    if (!result.ok) return setError(result.error);
    toast.show({ title: t("resent"), tone: "info" });
  };

  return (
    <FormStep
      title={t("verifyTitle")}
      lead={t("verifyLede", { destination: shown })}
      busy={verifying}
      exit="back"
      onExit={() => router.back()}
      actions={
        <ActionBar
          secondary={
            wait > 0 ? (
              <Text variant="callout" tone="secondary" align="center" tabular>
                {t("resendIn", { seconds: wait })}
              </Text>
            ) : (
              <PillButton
                label={t("resend")}
                icon="rotate"
                kind="quiet"
                onPress={resend}
              />
            )
          }
        >
          <PillButton
            testID="sign-in-verify"
            label={t("verify")}
            onPress={() => void verify(code)}
            disabled={code.length !== 6}
          />
        </ActionBar>
      }
    >
      <View style={styles.field}>
        <SegmentedField
          testID="sign-in-code"
          label={t("codeLabel")}
          pattern="######"
          slot="0"
          oneTimeCode
          value={code}
          error={Boolean(error)}
          autoFocus
          onChange={(next) => {
            setCode(next);
            if (error) setError(null);
          }}
          onComplete={(done) => {
            if (!verifying) void verify(done);
          }}
        />
        {error && !(error === "rateLimited" && wait === 0) ? (
          <Text
            tone="danger"
            variant="callout"
            accessibilityLiveRegion="assertive"
          >
            {t(error)}
          </Text>
        ) : null}
      </View>
    </FormStep>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.sm },
});

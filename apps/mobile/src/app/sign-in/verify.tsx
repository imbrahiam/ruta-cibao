import { formatPhone } from "@ruta/shared/phone";
import { hashKey } from "@tanstack/react-query";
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
import {
  refusesCode,
  type SignInErrorKey,
  signInErrorKey,
} from "@/features/auth/errors";
import { closeSignIn, needsName } from "@/features/auth/session";
import { transportProblem } from "@/features/offline/transport";
import { api, orpc } from "@/lib/api";
import { authClient } from "@/lib/auth";
import { queryClient } from "@/lib/query";
import { ActionBar, PillButton } from "@/ui/button";
import { OtpInput } from "@/ui/field";
import { FormStep } from "@/ui/form-step";
import { Icon } from "@/ui/icon";
import { haptic } from "@/ui/pressable";
import { Notice } from "@/ui/states";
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
  const [error, setError] = useState<
    SignInErrorKey | "verifyRateLimited" | null
  >(null);
  // The code the server refused: Confirmar waits for a digit to change.
  const [rejected, setRejected] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  // The server took the code: Confirmar keeps its spinner while the account loads.
  const [accepted, setAccepted] = useState(false);
  const [resending, setResending] = useState(false);
  // The check got no answer: the code is still good, so say why and offer it again.
  const [problem, setProblem] = useState<"offline" | "serverDown" | null>(null);
  const { waitSeconds: wait } = useCodeState(method, destination);

  // Going back mid-check would drop a code that is already being verified.
  usePreventRemove(verifying, () => undefined);

  const shown =
    method === "phone" ? `+1 ${formatPhone(destination)}` : destination;

  const verify = useCallback(
    async (otp: string) => {
      setVerifying(true);
      setError(null);
      setProblem(null);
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
        setProblem((await transportProblem(caught)) ?? "serverDown");
        void haptic("error");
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
        // Too many checks in a row: about confirming, not about asking for a code.
        setError(reason === "rateLimited" ? "verifyRateLimited" : reason);
        if (refusesCode(reason)) setRejected(otp);
        return;
      }
      markCodeSpent(method, destination);
      setAccepted(true);
      // Only who is signed in decides the next step: wait for that alone and
      // let the rest (the map's places among them) refetch behind the modal.
      const meHash = hashKey(orpc.me.get.queryKey());
      void queryClient.invalidateQueries({
        predicate: (query) => query.queryHash !== meHash,
      });
      // A new account has a blank name; the app does not go on until it has one.
      const [me] = await Promise.all([
        api.me.get().catch(() => null),
        queryClient.invalidateQueries({
          queryKey: orpc.me.get.queryKey(),
          exact: true,
        }),
      ]);
      if (me && needsName(me)) {
        router.replace("/sign-in/profile");
        return;
      }
      closeSignIn();
      toast.show({ title: t("welcome") });
    },
    [destination, method, t, toast],
  );

  const resend = async () => {
    setError(null);
    setResending(true);
    const result = await requestCode(method, destination);
    setResending(false);
    if (!result.ok) return setError(result.error);
    toast.show({ title: t("resent"), tone: "info" });
  };

  const shownError =
    error && !(error === "rateLimited" && wait === 0) ? t(error) : undefined;

  return (
    <FormStep
      title={t("verifyTitle")}
      lead={t("verifyLede")}
      missing={code.length === 6 || code === rejected ? [] : [t("codeLabel")]}
      busy={verifying}
      exit="back"
      onExit={() => router.back()}
      actions={
        <ActionBar>
          <PillButton
            testID="sign-in-verify"
            label={problem ? tc("retry") : t("verify")}
            onPress={() => void verify(code)}
            loading={accepted}
            disabled={code.length !== 6 || code === rejected}
          />
        </ActionBar>
      }
    >
      <View style={styles.field}>
        {/* Always on screen, whatever the text size: where the code went. */}
        <View style={styles.destination} testID="sign-in-destination">
          <Icon
            name={method === "phone" ? "phone" : "mail"}
            size={20}
            color="textSecondary"
          />
          <Text
            variant="bodyStrong"
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            style={styles.destinationText}
          >
            {shown}
          </Text>
        </View>
        <OtpInput
          testID="sign-in-code"
          label={t("codeLabel")}
          value={code}
          error={shownError}
          autoFocus
          onChange={(next) => {
            setCode(next);
            if (error) setError(null);
            if (problem) setProblem(null);
            if (next.length === 6 && !verifying && !accepted) void verify(next);
          }}
        />
        {problem ? (
          <Notice
            live="assertive"
            icon={problem === "offline" ? "wifiOff" : "cloudAlert"}
            tone={problem === "offline" ? "offline" : "warning"}
            title={tc(problem === "offline" ? "offline" : "serverDown")}
            body={tc(problem === "offline" ? "offlineBody" : "serverDownBody")}
          />
        ) : null}
        <PillButton
          label={wait > 0 ? t("resendIn", { seconds: wait }) : t("resend")}
          icon={wait > 0 ? "clock" : "rotateCcw"}
          // Once it can be pressed it reads as an action, not as grey text.
          kind="tonal"
          compact
          fill={false}
          tabular
          loading={resending}
          disabled={wait > 0}
          onPress={resend}
        />
      </View>
    </FormStep>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.md },
  destination: { flexDirection: "row", alignItems: "center", gap: space.sm },
  destinationText: { flex: 1 },
});

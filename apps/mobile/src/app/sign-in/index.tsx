import { normalizePhone } from "@ruta/shared/phone";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Linking, StyleSheet, View } from "react-native";
import { useKeyboardState } from "react-native-keyboard-controller";
import { useTranslations } from "use-intl";
import {
  requestCode,
  type SignInMethod,
  useCodeState,
} from "@/features/auth/code-requests";
import type { SignInErrorKey } from "@/features/auth/errors";
import { dropWantedAction } from "@/features/auth/session";
import { ActionBar, PillButton } from "@/ui/button";
import { useCompactKeyboard } from "@/ui/compact-keyboard";
import {
  Field,
  FieldLabel,
  FieldMessage,
  SegmentedField,
  type TextInputHandle,
} from "@/ui/field";
import { FormStep } from "@/ui/form-step";
import { Icon } from "@/ui/icon";
import { Segmented } from "@/ui/segmented";
import { Text } from "@/ui/text";
import { space, useLargeText } from "@/ui/theme";
import { useToast } from "@/ui/toast";

const TERMS_URL = "https://rutacibao.app/terms";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function SignInScreen() {
  const t = useTranslations("signIn");
  const toast = useToast();
  const [method, setMethod] = useState<SignInMethod>("phone");
  const [digits, setDigits] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<
    SignInErrorKey | "phoneInvalid" | "emailInvalid" | null
  >(null);
  const [sending, setSending] = useState(false);
  const input = useRef<TextInputHandle>(null);
  // On a short window the terms shrink to one line, still a link.
  const compact = useCompactKeyboard();
  // With the keypad up the action bar stands right under the field: the
  // terms take one row (the short sentence beside its button) so the button
  // is never under the bar's "Falta" line.
  const keyboard = useKeyboardState((state) => state.isVisible);
  const largeText = useLargeText();
  const termsRow = keyboard && !largeText;

  // The address the field currently holds, once it is complete.
  const address =
    method === "phone"
      ? normalizePhone(digits)
      : EMAIL.test(email.trim())
        ? email.trim().toLowerCase()
        : null;
  const { waitSeconds, codeLive } = useCodeState(method, address ?? "");

  // The rate-limit message goes away when its wait ends.
  useEffect(() => {
    if (error === "rateLimited" && waitSeconds === 0) setError(null);
  }, [error, waitSeconds]);

  const goToCode = (destination: string) =>
    router.push({
      pathname: "/sign-in/verify",
      params: { method, destination },
    });

  const send = async () => {
    setError(null);
    if (!address) {
      return setError(method === "phone" ? "phoneInvalid" : "emailInvalid");
    }
    // A code already sent is still good: go back to it without a new request.
    if (codeLive) return goToCode(address);
    if (waitSeconds > 0) return;
    setSending(true);
    const result = await requestCode(method, address);
    setSending(false);
    if (!result.ok) return setError(result.error);
    goToCode(address);
  };

  const wait =
    waitSeconds > 60
      ? t("waitMinutes", { minutes: Math.ceil(waitSeconds / 60) })
      : t("waitSeconds", { seconds: waitSeconds });
  // Ten digits that are not a Dominican number (700…) say so at once, in
  // place of the helper: a grey button alone gave no reason.
  const phoneWrong = method === "phone" && digits.length === 10 && !address;
  const errorText = error
    ? t(error)
    : phoneWrong
      ? t("phoneInvalid")
      : undefined;
  // No answer from the network: told apart from a wrong entry by its glyph.
  const noAnswer = error === "sendOffline" || error === "sendServerDown";
  const messageIcon = error === "sendOffline" ? "wifiOff" : "cloudAlert";

  // The wait is announced once, when it starts; its seconds are not read out.
  const waiting = waitSeconds > 0;
  const announced = useRef(wait);
  useEffect(() => {
    announced.current = wait;
  }, [wait]);
  useEffect(() => {
    if (waiting) AccessibilityInfo.announceForAccessibility(announced.current);
  }, [waiting]);

  const openTerms = () =>
    Linking.openURL(TERMS_URL).catch(() => {
      // expected: no browser to open the link.
      toast.show({ title: t("unavailable"), tone: "error" });
    });

  return (
    <FormStep
      title={t("title")}
      lead={t("lede")}
      busy={sending}
      // A wrong number already says why under the field; "Falta" would not.
      missing={
        address || phoneWrong
          ? []
          : [method === "phone" ? t("phoneLabel") : t("emailLabel")]
      }
      onExit={() => {
        dropWantedAction();
        router.back();
      }}
      actions={
        <ActionBar
          secondary={
            waitSeconds > 0 ? (
              <View style={styles.wait}>
                <Icon name="clock" size={18} color="textSecondary" />
                <Text variant="callout" tone="secondary" tabular>
                  {wait}
                </Text>
              </View>
            ) : null
          }
        >
          <PillButton
            testID="sign-in-send"
            label={codeLive ? t("useSentCode") : t("sendCode")}
            onPress={send}
            disabled={!address || (waitSeconds > 0 && !codeLive)}
          />
        </ActionBar>
      }
    >
      <Segmented<SignInMethod>
        accessibilityLabel={t("methodLabel")}
        value={method}
        onChange={(next) => {
          setMethod(next);
          setError(null);
          requestAnimationFrame(() => input.current?.focus());
        }}
        options={[
          { value: "phone", label: t("phone") },
          { value: "email", label: t("email") },
        ]}
      />

      {method === "phone" ? (
        <View style={styles.field}>
          {/* The field speaks its own label; the drawn one is for the eye. */}
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <FieldLabel>{t("phoneLabel")}</FieldLabel>
          </View>
          <SegmentedField
            key="phone"
            testID="sign-in-phone"
            label={t("phoneLabel")}
            prefix="+1"
            pattern="### ### ####"
            placeholder={t("phoneExample")}
            value={digits}
            onChange={(next) => {
              setDigits(next);
              if (error) setError(null);
            }}
            error={Boolean(errorText)}
            autoFocus
          />
          {errorText ? (
            <FieldMessage
              icon={noAnswer ? messageIcon : "alertCircle"}
              live="assertive"
            >
              {errorText}
            </FieldMessage>
          ) : (
            <Text variant="callout" tone="secondary">
              {t("phoneHelper")}
            </Text>
          )}
        </View>
      ) : (
        <Field
          key="email"
          ref={input}
          testID="sign-in-email"
          label={t("emailLabel")}
          error={noAnswer ? undefined : errorText}
          placeholder={t("emailPlaceholder")}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          textContentType="emailAddress"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="send"
          autoFocus
          onSubmitEditing={send}
        />
      )}
      {method === "email" && noAnswer && errorText ? (
        <FieldMessage icon={messageIcon} live="assertive">
          {errorText}
        </FieldMessage>
      ) : null}

      {/* The terms are a real button on every window height; with the
          keypad up they keep the shorter sentence, on one row. */}
      <View style={termsRow ? styles.termsRow : styles.terms}>
        <Text
          variant="callout"
          tone="secondary"
          style={termsRow ? styles.termsWords : undefined}
        >
          {compact || termsRow ? t("termsShort") : t("terms")}
        </Text>
        <PillButton
          label={t("termsAction")}
          // On a short window with the keypad up the glyph gives its width
          // to the sentence, which then takes two lines instead of three.
          icon={compact ? undefined : "fileText"}
          kind="quiet"
          compact
          fill={false}
          onPress={() => void openTerms()}
          testID="sign-in-terms"
        />
      </View>
    </FormStep>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.sm },
  wait: { flexDirection: "row", alignItems: "center", gap: space.sm },
  terms: { alignItems: "flex-start", gap: space.sm },
  termsRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  termsWords: { flex: 1 },
});

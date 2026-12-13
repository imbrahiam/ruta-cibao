import { normalizePhone } from "@ruta/shared/phone";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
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
  SegmentedField,
  type TextInputHandle,
} from "@/ui/field";
import { FormStep } from "@/ui/form-step";
import { Icon } from "@/ui/icon";
import { Segmented } from "@/ui/segmented";
import { Text } from "@/ui/text";
import { space } from "@/ui/theme";

const TERMS_URL = "https://rutacibao.app/terms";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function SignInScreen() {
  const t = useTranslations("signIn");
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
  const errorText = error ? t(error) : undefined;

  return (
    <FormStep
      title={t("title")}
      lead={t("lede")}
      busy={sending}
      onExit={() => {
        dropWantedAction();
        router.back();
      }}
      actions={
        <ActionBar
          secondary={
            waitSeconds > 0 ? (
              <View style={styles.wait} accessibilityLiveRegion="polite">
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
          <FieldLabel>{t("phoneLabel")}</FieldLabel>
          <SegmentedField
            key="phone"
            testID="sign-in-phone"
            label={t("phoneLabel")}
            prefix="+1"
            pattern="### ### ####"
            placeholder="809 555 0123"
            value={digits}
            onChange={(next) => {
              setDigits(next);
              if (error) setError(null);
            }}
            error={Boolean(errorText)}
            autoFocus
          />
          <Text
            variant="callout"
            tone={errorText ? "danger" : "secondary"}
            accessibilityLiveRegion={errorText ? "assertive" : undefined}
          >
            {errorText ?? t("phoneHelper")}
          </Text>
        </View>
      ) : (
        <Field
          key="email"
          ref={input}
          testID="sign-in-email"
          label={t("emailLabel")}
          error={errorText}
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

      {compact ? (
        <Text
          variant="callout"
          tone="secondary"
          accessibilityRole="link"
          onPress={() => void Linking.openURL(TERMS_URL)}
        >
          {t("termsShort")}
        </Text>
      ) : (
        <Text variant="callout" tone="secondary">
          {t("terms")}
        </Text>
      )}
    </FormStep>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.sm },
  wait: { flexDirection: "row", alignItems: "center", gap: space.sm },
});

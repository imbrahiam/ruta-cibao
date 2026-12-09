import { normalizePhone } from "@ruta/shared/phone";
import { router } from "expo-router";
import { Clock, X } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  KeyboardAwareScrollView,
  KeyboardStickyView,
} from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import {
  requestCode,
  type SignInMethod,
  useCodeState,
} from "@/features/auth/code-requests";
import type { SignInErrorKey } from "@/features/auth/errors";
import { usePhoneInput } from "@/features/auth/phone-input";
import { dropWantedAction } from "@/features/auth/session";
import { BrandMark } from "@/ui/brand";
import { Button } from "@/ui/button";
import { Field, type TextInputHandle } from "@/ui/field";
import { Segmented } from "@/ui/segmented";
import { IconButton } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { space, useTheme } from "@/ui/theme";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** Height of the sticky send button bar above the keyboard. */
const FOOTER = 96;

export default function SignInScreen() {
  const t = useTranslations("signIn");
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [method, setMethod] = useState<SignInMethod>("email");
  const phone = usePhoneInput();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<
    SignInErrorKey | "phoneInvalid" | "emailInvalid" | null
  >(null);
  const [sending, setSending] = useState(false);
  const input = useRef<TextInputHandle>(null);

  // The address the field currently holds, once it is complete.
  const address =
    method === "phone"
      ? normalizePhone(phone.value)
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
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={[styles.close, { top: insets.top + space.sm }]}>
        <IconButton
          icon={X}
          label={t("close")}
          onPress={() => {
            dropWantedAction();
            router.back();
          }}
          haptic="none"
        />
      </View>
      {/* The offset clears the field's helper/error line plus the sticky
          send button, so an error is never hidden behind it. */}
      <KeyboardAwareScrollView
        bottomOffset={FOOTER + 52}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + space.xxl + space.md },
        ]}
      >
        <BrandMark size={56} />
        <View style={styles.heading}>
          <Text variant="largeTitle" accessibilityRole="header">
            {t("title")}
          </Text>
          <Text variant="callout" tone="secondary">
            {t("lede")}
          </Text>
        </View>

        <Segmented<SignInMethod>
          accessibilityLabel={t("methodLabel")}
          value={method}
          onChange={(next) => {
            setMethod(next);
            setError(null);
            requestAnimationFrame(() => input.current?.focus());
          }}
          options={[
            { value: "email", label: t("email") },
            { value: "phone", label: t("phone") },
          ]}
        />

        {method === "phone" ? (
          <Field
            key="phone"
            ref={input}
            testID="sign-in-phone"
            label={t("phoneLabel")}
            helper={t("phoneHelper")}
            error={errorText}
            prefix="+1"
            placeholder={t("phonePlaceholder")}
            value={phone.value}
            selection={phone.selection}
            onChangeText={phone.onChangeText}
            onSelectionChange={phone.onSelectionChange}
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            autoComplete="tel-national"
            autoFocus
            onSubmitEditing={send}
          />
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
            onSubmitEditing={send}
          />
        )}

        <Text variant="footnote" tone="tertiary">
          {t("terms")}
        </Text>
      </KeyboardAwareScrollView>

      <KeyboardStickyView offset={{ opened: insets.bottom - space.sm }}>
        <View
          style={[
            styles.footer,
            {
              paddingBottom: insets.bottom + space.sm,
              backgroundColor: colors.background,
            },
          ]}
        >
          {waitSeconds > 0 ? (
            <View style={styles.wait} accessibilityLiveRegion="polite">
              <Clock size={18} color={colors.textTertiary} />
              <Text variant="subhead" tone="tertiary" tabular>
                {wait}
              </Text>
            </View>
          ) : null}
          <Button
            testID="sign-in-send"
            label={codeLive ? t("useSentCode") : t("sendCode")}
            onPress={send}
            loading={sending}
            disabled={!address || (waitSeconds > 0 && !codeLive)}
            block
          />
        </View>
      </KeyboardStickyView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  close: { position: "absolute", right: space.md, zIndex: 2 },
  content: {
    paddingHorizontal: space.lg,
    gap: space.lg,
    paddingBottom: FOOTER + space.xl,
  },
  heading: { gap: space.sm },
  footer: { paddingHorizontal: space.lg, paddingTop: space.sm, gap: space.sm },
  wait: { flexDirection: "row", alignItems: "center", gap: space.sm },
});

import { router, Stack } from "expo-router";
import { Check } from "lucide-react-native";
import { type ReactNode, useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { PillButton } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { haptic } from "@/ui/pressable";
import { Rise } from "@/ui/rise";
import { SheetBar } from "@/ui/sheet-header";
import { Text } from "@/ui/text";
import { metrics, space, useTheme } from "@/ui/theme";

/**
 * A form on paper: a title bar, scrolling fields and one ink pill pinned to
 * the bottom that shows a spinner while it sends.
 */
export function FormScreen({
  title,
  submit,
  sending = false,
  enabled = true,
  onSend,
  onClose = () => router.back(),
  children,
}: {
  title: string;
  submit: string;
  sending?: boolean;
  enabled?: boolean;
  onSend: () => void;
  onClose?: () => void;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={{ paddingTop: insets.top }}>
        <SheetBar title={title} onClose={onClose} />
      </View>
      <KeyboardAwareScrollView
        bottomOffset={24}
        style={styles.flex}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        {children}
      </KeyboardAwareScrollView>
      <View
        style={[
          styles.footer,
          {
            backgroundColor: colors.background,
            paddingBottom: insets.bottom + 10,
          },
        ]}
      >
        <PillButton
          label={submit}
          loading={sending}
          disabled={!enabled}
          onPress={onSend}
          testID="form-submit"
        />
      </View>
    </View>
  );
}

/** A submitted form's last word: the mark draws in, one line, done. */
export function SentView({
  title,
  message,
  onDone = () => router.back(),
}: {
  title: string;
  message?: string;
  onDone?: () => void;
}) {
  const tc = useTranslations("common");
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const shown = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (!reduced)
      shown.set(withSpring(1, { duration: 500, dampingRatio: 0.65 }));
    void haptic("success");
  }, [reduced, shown]);

  const mark = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ scale: 0.6 + 0.4 * shown.get() }],
  }));

  return (
    <View
      style={[
        styles.screen,
        {
          backgroundColor: colors.background,
          paddingTop: insets.top,
          paddingBottom: insets.bottom + 10,
        },
      ]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.sent}>
        <Animated.View
          style={[styles.disc, { backgroundColor: colors.accent }, mark]}
        >
          <Icon as={Check} size={36} color="onAccent" strokeWidth={2.6} />
        </Animated.View>
        <Rise order={1} style={styles.sentCopy}>
          <Text
            variant="title"
            align="center"
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
          >
            {title}
          </Text>
          {message ? (
            <Text tone="secondary" align="center">
              {message}
            </Text>
          ) : null}
        </Rise>
      </View>
      <Rise order={2} style={styles.footer}>
        <PillButton label={tc("done")} onPress={onDone} testID="sent-done" />
      </Rise>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  content: {
    gap: 14,
    paddingHorizontal: space.gutter,
    paddingTop: space.sm,
    paddingBottom: space.lg,
    width: "100%",
    maxWidth: metrics.form,
    alignSelf: "center",
  },
  footer: {
    paddingHorizontal: space.gutter,
    paddingTop: 10,
    width: "100%",
    maxWidth: metrics.form,
    alignSelf: "center",
  },
  sent: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 18,
    paddingHorizontal: space.gutter,
  },
  disc: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: "center",
    justifyContent: "center",
  },
  sentCopy: { gap: 8, alignItems: "center" },
});

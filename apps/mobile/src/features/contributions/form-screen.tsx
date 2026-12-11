import { router, Stack } from "expo-router";
import { Check, CloudOff, X } from "lucide-react-native";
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
import { ACTION_BAR_SPACE, ActionBar, PillButton } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { haptic } from "@/ui/pressable";
import { Rise } from "@/ui/rise";
import { IconButton } from "@/ui/surfaces";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { metrics, space, useTheme } from "@/ui/theme";

/** The way out of a full-screen form: a round close button on the page's top edge. */
export function CloseBar() {
  const tc = useTranslations("common");
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.top, { paddingTop: insets.top + space.sm }]}>
      <IconButton
        icon={X}
        label={tc("close")}
        variant="glass"
        onPress={() => router.back()}
      />
    </View>
  );
}

/**
 * A form as one step: a close button, the question as a headline, one
 * sentence under it, the fields, and the main pill riding above the keyboard.
 */
export function FormScreen({
  title,
  lead,
  submit,
  sending = false,
  enabled = true,
  onSend,
  children,
}: {
  /** The question the step asks. */
  title: string;
  lead?: string;
  submit: string;
  sending?: boolean;
  enabled?: boolean;
  onSend: () => void;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <CloseBar />
      <KeyboardAwareScrollView
        bottomOffset={ACTION_BAR_SPACE}
        style={styles.screen}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: ACTION_BAR_SPACE + insets.bottom },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        <View style={styles.intro}>
          <Text
            variant="headline"
            accessibilityRole="header"
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
          >
            {title}
          </Text>
          {lead ? <Text variant="lead">{lead}</Text> : null}
        </View>
        {children}
      </KeyboardAwareScrollView>
      <ActionBar>
        <PillButton
          label={submit}
          loading={sending}
          disabled={!enabled}
          onPress={onSend}
          testID="form-submit"
        />
      </ActionBar>
    </View>
  );
}

/**
 * A submitted form's last word: a check (or a cloud when it is saved on the
 * phone until there is signal), what happened in one headline, and the next
 * step, to see it among your contributions or to be done.
 */
export function SentView({
  title,
  message,
  queued = false,
}: {
  title: string;
  message: string;
  /** Saved on this phone and waiting for a signal. */
  queued?: boolean;
}) {
  const t = useTranslations("contribute");
  const tc = useTranslations("common");
  const to = useTranslations("offline");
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
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View
        style={[styles.sent, { paddingTop: insets.top + space.xxl + space.xl }]}
      >
        <Animated.View
          style={[
            styles.disc,
            { backgroundColor: queued ? colors.warningSoft : colors.accent },
            mark,
          ]}
        >
          <Icon
            as={queued ? CloudOff : Check}
            size={36}
            color={queued ? "warningInk" : "onAccent"}
            strokeWidth={2.6}
          />
        </Animated.View>
        <Rise order={1} style={styles.sentCopy}>
          <Text
            variant="headline"
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
          >
            {title}
          </Text>
          {message ? <Text variant="lead">{message}</Text> : null}
          {queued ? (
            <StatusTag
              label={to("outboxStatusWaiting")}
              tone="warning"
              icon={CloudOff}
            />
          ) : null}
        </Rise>
      </View>
      <ActionBar
        secondary={
          <PillButton
            label={tc("done")}
            kind="quiet"
            onPress={() => router.back()}
            testID="sent-done"
          />
        }
      >
        <PillButton
          label={t("viewStatus")}
          onPress={() => router.dismissTo("/contributions")}
        />
      </ActionBar>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { paddingHorizontal: space.md, paddingBottom: space.sm },
  content: {
    gap: space.md,
    paddingHorizontal: space.gutter,
    paddingTop: space.sm,
    width: "100%",
    maxWidth: metrics.form,
    alignSelf: "center",
  },
  intro: { gap: space.sm + 4, paddingBottom: space.sm },
  sent: {
    flex: 1,
    gap: space.lg,
    paddingHorizontal: space.gutter,
  },
  disc: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  sentCopy: { gap: space.sm + 4, alignItems: "flex-start" },
});

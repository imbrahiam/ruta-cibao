import { router, Stack } from "expo-router";
import { Check, CloudOff } from "lucide-react-native";
import { type ReactNode, useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { ActionBar, PillButton } from "@/ui/button";
import { FormStep } from "@/ui/form-step";
import { Icon } from "@/ui/icon";
import { haptic } from "@/ui/pressable";
import { Rise } from "@/ui/rise";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { space, useTheme } from "@/ui/theme";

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
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <FormStep
        title={title}
        lead={lead}
        onExit={() => router.back()}
        busy={sending}
        actions={
          <ActionBar>
            <PillButton
              label={submit}
              disabled={!enabled}
              onPress={onSend}
              testID="form-submit"
            />
          </ActionBar>
        }
      >
        {children}
      </FormStep>
    </>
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

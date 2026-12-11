import { ChevronLeft, X } from "lucide-react-native";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { ACTION_BAR_SPACE } from "./button";
import { Spinner } from "./states";
import { IconButton } from "./surfaces";
import { Text } from "./text";
import { metrics, space, useTheme } from "./theme";

/**
 * One step of a form or of signing in: a round close or back button, the
 * question as a headline, one plain sentence, the fields, and the actions
 * riding above the keyboard. While `busy` the page is empty but for a centred
 * spinner; the inputs stay mounted and the keyboard stays up.
 */
export function FormStep({
  title,
  lead,
  exit = "close",
  onExit,
  trailing,
  busy = false,
  actions,
  children,
}: {
  title: string;
  lead?: string;
  /** A close (X) or back (chevron) button, top left. */
  exit?: "close" | "back";
  /** Without it there is no button (a step that cannot be left). */
  onExit?: () => void;
  /** Beside the button, on the right (a step count). */
  trailing?: ReactNode;
  busy?: boolean;
  /** An `ActionBar`. */
  actions: ReactNode;
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const tc = useTranslations("common");
  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      <View
        style={[styles.screen, busy && styles.hidden]}
        pointerEvents={busy ? "none" : "auto"}
      >
        <KeyboardAwareScrollView
          bottomOffset={ACTION_BAR_SPACE}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          contentContainerStyle={{
            paddingTop: insets.top + 72,
            paddingHorizontal: space.gutter,
            paddingBottom: ACTION_BAR_SPACE + insets.bottom,
          }}
        >
          <View style={styles.column}>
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
            {children ? <View style={styles.body}>{children}</View> : null}
          </View>
        </KeyboardAwareScrollView>
        {onExit ? (
          <View style={[styles.corner, { top: insets.top + space.sm }]}>
            <IconButton
              icon={exit === "close" ? X : ChevronLeft}
              label={exit === "close" ? tc("close") : tc("back")}
              variant="glass"
              onPress={onExit}
              haptic="none"
            />
            {trailing}
          </View>
        ) : null}
      </View>
      {busy ? (
        <View style={styles.busy}>
          <Spinner />
        </View>
      ) : (
        actions
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  hidden: { opacity: 0 },
  column: {
    width: "100%",
    maxWidth: metrics.form,
    alignSelf: "center",
    gap: space.md,
  },
  body: { gap: space.md, paddingTop: space.sm },
  corner: {
    position: "absolute",
    left: space.md,
    right: space.gutter,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  busy: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
});

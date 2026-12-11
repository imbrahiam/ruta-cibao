import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ACTION_BAR_SPACE } from "@/ui/button";
import { Spinner } from "@/ui/states";
import { Text } from "@/ui/text";
import { space, useTheme } from "@/ui/theme";

/**
 * One step of signing in: the question as a headline, one plain sentence, the
 * field, and the actions riding above the keyboard. While `busy` the page is
 * empty but for a centred spinner (the keyboard stays up).
 */
export function AuthStep({
  title,
  lead,
  corner,
  busy = false,
  actions,
  children,
}: {
  title: string;
  lead: string;
  /** The round close or back button, top left. */
  corner?: ReactNode;
  busy?: boolean;
  /** An `ActionBar`. */
  actions: ReactNode;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      <View
        style={[styles.screen, busy && styles.hidden]}
        pointerEvents={busy ? "none" : "auto"}
      >
        <KeyboardAwareScrollView
          bottomOffset={ACTION_BAR_SPACE}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingTop: insets.top + 72,
            paddingHorizontal: space.gutter,
            paddingBottom: ACTION_BAR_SPACE + insets.bottom,
            gap: space.md,
          }}
        >
          <Text variant="headline" accessibilityRole="header">
            {title}
          </Text>
          <Text variant="lead">{lead}</Text>
          <View style={styles.body}>{children}</View>
        </KeyboardAwareScrollView>
        {corner ? (
          <View style={[styles.corner, { top: insets.top + space.sm }]}>
            {corner}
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
  body: { gap: space.md, paddingTop: space.sm },
  corner: { position: "absolute", left: space.md },
  busy: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
});

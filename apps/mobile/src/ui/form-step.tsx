import { type ReactNode, useState } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import {
  ACTION_BAR_SPACE,
  ActionBarHeightProvider,
  FormBusyProvider,
} from "./button";
import { NavButton } from "./surfaces";
import { Text } from "./text";
import { curve, metrics, radius, space, timing, useTheme } from "./theme";

/** How far a step's body travels as it slides in. */
const SLIDE = 24;

/**
 * One step of a form or of signing in: a round close or back button, a slim
 * progress bar when the step is one of several, the question as a headline,
 * one plain sentence, the fields, and the actions riding above the keyboard.
 * When `step` changes the body slides in from the reading direction (forward
 * from the right, back from the left). While `busy` everything stays on
 * screen, the page ignores touches and the main pill shows its spinner in
 * place, so the keyboard and the typed values never leave.
 */
export function FormStep({
  title,
  lead,
  exit = "close",
  onExit,
  trailing,
  step,
  total,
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
  /** Beside the button, on the right. */
  trailing?: ReactNode;
  /** This step's number, from 1; with `total` it draws the progress bar. */
  step?: number;
  total?: number;
  busy?: boolean;
  /** An `ActionBar`. */
  actions: ReactNode;
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const tc = useTranslations("common");
  const reduced = useReducedMotion();

  // The direction of the last step change; 0 until the step first changes.
  const [moved, setMoved] = useState({ step, direction: 0 });
  if (moved.step !== step) {
    setMoved({
      step,
      direction: (step ?? 0) > (moved.step ?? 0) ? 1 : -1,
    });
  }
  const offset = reduced ? 0 : moved.direction * SLIDE;
  const enter =
    moved.direction === 0
      ? null
      : {
          animationName: {
            from: { opacity: 0, transform: [{ translateX: offset }] },
            to: { opacity: 1, transform: [{ translateX: 0 }] },
          },
          animationDuration: reduced ? timing.fast : timing.base,
          animationTimingFunction: curve.out,
        };
  const progress =
    step !== undefined && total ? Math.min(Math.max(step / total, 0), 1) : null;
  // The bar's real height (a second pill, a helper line, the home inset), so
  // the last line of the step always ends above it.
  const [bar, setBar] = useState(ACTION_BAR_SPACE + insets.bottom);
  const measureBar = (height: number) =>
    setBar((now) => (Math.abs(now - height) < 0.5 ? now : height));

  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      <View style={styles.screen} pointerEvents={busy ? "none" : "auto"}>
        <KeyboardAwareScrollView
          bottomOffset={bar}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          contentContainerStyle={{
            paddingTop: insets.top + 72,
            paddingHorizontal: space.gutter,
            paddingBottom: bar + space.md,
          }}
        >
          <Animated.View key={step ?? "step"} style={[styles.column, enter]}>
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
          </Animated.View>
        </KeyboardAwareScrollView>
        {onExit || progress !== null || trailing ? (
          <View style={[styles.corner, { top: insets.top + space.sm }]}>
            {onExit ? (
              <NavButton
                icon={exit === "close" ? "close" : "chevronLeft"}
                label={exit === "close" ? tc("close") : tc("back")}
                onPress={onExit}
              />
            ) : null}
            {progress !== null && step !== undefined && total ? (
              <View
                style={[styles.track, { backgroundColor: colors.paper3 }]}
                accessibilityRole="progressbar"
                accessibilityValue={{ min: 0, max: total, now: step }}
              >
                <Animated.View
                  style={[
                    styles.fill,
                    {
                      backgroundColor: colors.brand,
                      transform: [{ scaleX: progress }],
                      transitionProperty: "transform",
                      transitionDuration: reduced ? 0 : timing.slow,
                      transitionTimingFunction: curve.out,
                    },
                  ]}
                />
              </View>
            ) : (
              <View style={styles.spacer} />
            )}
            {trailing}
          </View>
        ) : null}
      </View>
      <ActionBarHeightProvider value={measureBar}>
        <FormBusyProvider value={busy}>{actions}</FormBusyProvider>
      </ActionBarHeightProvider>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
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
    gap: space.md,
  },
  spacer: { flex: 1 },
  track: {
    flex: 1,
    height: 4,
    borderRadius: radius.pill,
    overflow: "hidden",
  },
  fill: {
    width: "100%",
    height: "100%",
    borderRadius: radius.pill,
    transformOrigin: "left",
  },
});

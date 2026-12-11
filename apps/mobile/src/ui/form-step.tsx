import { useNavigation } from "expo-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  findNodeHandle,
  Platform,
  StyleSheet,
  View,
  type ViewInstance,
} from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import {
  ACTION_BAR_SPACE,
  ActionBarHeightProvider,
  FormBusyProvider,
  FormMissingProvider,
  useActionBarRest,
} from "./button";
import { haptic } from "./pressable";
import { ScrollEdge, useScrollEdge } from "./scroll-edge";
import { NavButton } from "./surfaces";
import { Text } from "./text";
import {
  curve,
  metrics,
  radius,
  space,
  timing,
  useLargeText,
  useTheme,
} from "./theme";

/** How far a step's body travels as it slides in. */
const SLIDE = 24;
/** The fixed row with the way out, the progress bar and `trailing`. */
const HEADER_HEIGHT = 60;
/** A pull past this, from the top, asks to leave (`onPullToDismiss`). */
const PULL_TO_DISMISS = 60;
/** Nothing missing (one array, so the bar's context stays stable). */
const NONE: readonly string[] = [];
/** Room kept under the focused field for its helper line ("Te faltan 40 letras"). */
const HELPER_LINE = 28;
/** How long a tap on the way out still counts as the reason a question opens. */
const EXIT_TAP_WINDOW = 1000;

let exitTap: { handle: number; at: number } | null = null;

/**
 * The way-out button of the step that was just tapped, so a question it
 * raises ("¿Salir?") opens anchored to it. Null when leaving came from a
 * swipe, a pull or Android back. Read once: the tap is forgotten after.
 */
export function takeExitAnchor(): number | null {
  const tap = exitTap;
  exitTap = null;
  return tap && Date.now() - tap.at < EXIT_TAP_WINDOW ? tap.handle : null;
}

/**
 * One step of a form or of signing in: a fixed row with a round close or back
 * button and a slim progress bar when the step is one of several, then the
 * question as a headline, one plain sentence, the fields, and the actions
 * riding on the keyboard. When `step` changes the body slides in from the
 * reading direction (forward from the right, back from the left). While
 * `busy` a clear layer over the body takes touches, the way out only answers
 * with a tap of haptics, and the main pill shows its spinner in place; the
 * focused field keeps focus, so the keyboard and the typed values never leave.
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
  inset = Platform.OS === "ios" ? "sheet" : "screen",
  missing = NONE,
  onPullToDismiss,
  actions,
  children,
}: {
  title: string;
  lead?: string;
  /** A close (X) or back (chevron) button, top left. */
  exit?: "close" | "back";
  /** Without it there is no button (a step that cannot be left). */
  onExit?: () => void;
  /** At the trailing end of the top row. */
  trailing?: ReactNode;
  /** This step's number, from 1; with `total` it draws the progress bar. */
  step?: number;
  total?: number;
  busy?: boolean;
  /**
   * `sheet`: presented as a sheet, the top row sits at the sheet's top edge.
   * `screen`: full screen (Android modals), the row starts under the status bar.
   */
  inset?: "sheet" | "screen";
  /** Names of the fields still missing; the action bar lists them ("Falta: …"). */
  missing?: readonly string[];
  /** Called once when the body is pulled down past 60 pt from the top. */
  onPullToDismiss?: () => void;
  /** An `ActionBar`. */
  actions: ReactNode;
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const tc = useTranslations("common");
  const reduced = useReducedMotion();
  const largeText = useLargeText();
  const edge = useScrollEdge();
  const barRest = useActionBarRest();
  const pulled = useRef(false);
  const exitButton = useRef<ViewInstance>(null);
  const navigation = useNavigation();
  // A send in flight must finish where the person can see it: no swipe-away.
  useEffect(() => {
    navigation.setOptions({ gestureEnabled: !busy });
  }, [navigation, busy]);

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
  // The bar's real height (a second pill, the missing line, the home inset),
  // so the last line of the step always ends above it.
  const [bar, setBar] = useState(ACTION_BAR_SPACE + insets.bottom);
  const measureBar = (height: number) =>
    setBar((now) => (Math.abs(now - height) < 0.5 ? now : height));
  const top = inset === "screen" ? insets.top : 0;
  // Large text: the sentence would push the fields off the first screen, so
  // the headline carries it for screen readers instead.
  const showLead = Boolean(lead) && !largeText;

  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      <View
        style={[
          styles.header,
          { height: HEADER_HEIGHT + top, paddingTop: top },
        ]}
      >
        {onExit ? (
          <View ref={exitButton} collapsable={false}>
            <NavButton
              icon={exit === "close" ? "close" : "chevronLeft"}
              label={exit === "close" ? tc("close") : tc("back")}
              // While the step submits the way out holds: leaving would orphan
              // the send (its result, its error, the draft it clears).
              onPress={
                busy
                  ? () => void haptic("light")
                  : () => {
                      const handle = findNodeHandle(exitButton.current);
                      exitTap =
                        handle == null ? null : { handle, at: Date.now() };
                      onExit();
                    }
              }
            />
          </View>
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
      <View style={styles.screen}>
        <KeyboardAwareScrollView
          // With the keyboard up the bar rides on it: the step keeps the
          // typed line and the helper under it above the part of the bar that
          // stands over the keyboard.
          bottomOffset={bar - barRest + space.md + HELPER_LINE}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          onScroll={edge.onScroll}
          scrollEventThrottle={16}
          onScrollBeginDrag={() => {
            pulled.current = false;
          }}
          onScrollEndDrag={(event) => {
            if (
              !onPullToDismiss ||
              pulled.current ||
              event.nativeEvent.contentOffset.y >= -PULL_TO_DISMISS
            ) {
              return;
            }
            pulled.current = true;
            onPullToDismiss();
          }}
          contentContainerStyle={{
            // At least the visible height, so a step can fill the free room
            // above the bar (the consultation's category tiles).
            flexGrow: 1,
            paddingTop: space.sm,
            paddingHorizontal: space.gutter,
            paddingBottom: bar + space.md,
          }}
        >
          <Animated.View key={step ?? "step"} style={[styles.column, enter]}>
            <Text
              variant="headline"
              accessibilityRole="header"
              accessibilityHint={lead && !showLead ? lead : undefined}
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              {title}
            </Text>
            {showLead ? <Text variant="lead">{lead}</Text> : null}
            {children ? <View style={styles.body}>{children}</View> : null}
          </Animated.View>
        </KeyboardAwareScrollView>
        {busy ? (
          // Takes touches while the step submits, without disabling the
          // focused field's ancestors (that would drop the keyboard).
          <View style={StyleSheet.absoluteFill} accessible={false} />
        ) : null}
        <ScrollEdge visible={edge.scrolled} style={styles.edge} />
      </View>
      <ActionBarHeightProvider value={measureBar}>
        <FormMissingProvider value={missing}>
          <FormBusyProvider value={busy}>{actions}</FormBusyProvider>
        </FormMissingProvider>
      </ActionBarHeightProvider>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.gutter,
  },
  column: {
    flexGrow: 1,
    width: "100%",
    maxWidth: metrics.form,
    alignSelf: "center",
    gap: space.md,
  },
  body: { flexGrow: 1, gap: space.md, paddingTop: space.sm },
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
  /** Hangs from the top of the body, just under the fixed row. */
  edge: { top: 0 },
});

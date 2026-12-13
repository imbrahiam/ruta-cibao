import { useNavigation } from "expo-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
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
import { useCompactKeyboard } from "./compact-keyboard";
import { haptic } from "./pressable";
import { ScrollEdge, useScrollEdge } from "./scroll-edge";
import { SHEET_ROW } from "./sheet-header";
import { StepProgress } from "./step-progress";
import { NavButton } from "./surfaces";
import { Text } from "./text";
import {
  curve,
  metrics,
  space,
  timing,
  type,
  useLargeText,
  useTheme,
} from "./theme";

/** How far a step's body travels as it slides in. */
const SLIDE = 24;
/** A pull past this, from the top, asks to leave (`onPullToDismiss`). */
const PULL_TO_DISMISS = 60;
/** Nothing missing (one array, so the bar's context stays stable). */
const NONE: readonly string[] = [];
/** Room kept under the focused field for its helper line ("Te faltan 40 letras"). */
const HELPER_LINE = type.callout.lineHeight + space.sm;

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
  // The bar's real height (a second pill, the missing line, the home inset),
  // so the last line of the step always ends above it.
  const [bar, setBar] = useState(ACTION_BAR_SPACE + insets.bottom);
  const measureBar = (height: number) =>
    setBar((now) => (Math.abs(now - height) < 0.5 ? now : height));
  const top = inset === "screen" ? insets.top : 0;
  // On a short window with the keyboard up the sentence goes (it stays in the
  // headline's hint), so the headline and the field are both in view. At large
  // text it stays, on two lines at most: it is the instruction.
  const compact = useCompactKeyboard();
  const showLead = Boolean(lead) && !compact;
  // Without step dots the top row is free for the title on a short window.
  const titleInBar = compact && !(step !== undefined && total);

  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      <View
        style={[styles.header, { height: SHEET_ROW + top, paddingTop: top }]}
      >
        {onExit ? (
          <NavButton
            icon={exit === "close" ? "close" : "chevronLeft"}
            label={exit === "close" ? tc("close") : tc("back")}
            // While the step submits the way out holds: leaving would orphan
            // the send (its result, its error, the draft it clears).
            onPress={busy ? () => void haptic("light") : onExit}
          />
        ) : null}
        {step !== undefined && total ? (
          <StepProgress
            step={step}
            total={total}
            label={tc("stepOf", { step, total })}
          />
        ) : titleInBar ? (
          // A short window with the keyboard up: the step's title moves
          // into this row, so it can never sit under the row's way out.
          <Text
            variant="bodyStrong"
            accessibilityRole="header"
            accessibilityHint={lead}
            numberOfLines={1}
            style={styles.barTitle}
          >
            {title}
          </Text>
        ) : (
          <View style={styles.spacer} />
        )}
        {titleInBar && onExit && !trailing ? (
          <View style={styles.barBalance} />
        ) : null}
        {trailing}
      </View>
      <View style={styles.screen}>
        <KeyboardAwareScrollView
          // With the keyboard up the bar rides on it: the step keeps the
          // typed line and the helper under it above the part of the bar that
          // stands over the keyboard.
          // On a short window with the keyboard up the bar has no "Falta"
          // line and the step no sentence: the helper fits beside the bar's
          // fade, and asking for its line too scrolled the step's top under
          // the top row.
          bottomOffset={bar - barRest + space.md + (compact ? 0 : HELPER_LINE)}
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
          <Animated.View
            key={step ?? "step"}
            style={[styles.column, compact && styles.tight, enter]}
          >
            {titleInBar ? null : (
              <Text
                variant={compact ? "sheetTitle" : "headline"}
                accessibilityRole="header"
                accessibilityHint={lead && !showLead ? lead : undefined}
                numberOfLines={2}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
              >
                {title}
              </Text>
            )}
            {showLead ? (
              <Text variant="lead" numberOfLines={largeText ? 2 : undefined}>
                {lead}
              </Text>
            ) : null}
            {children ? (
              <View style={[styles.body, compact && styles.tightBody]}>
                {children}
              </View>
            ) : null}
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
  // A short window with the keyboard up closes the rhythm to half, so the
  // headline stays clear of the top row while the field and its line show.
  tight: { gap: space.sm },
  tightBody: { gap: space.sm, paddingTop: 0 },
  spacer: { flex: 1 },
  barTitle: { flex: 1, textAlign: "center" },
  /** As wide as the way out, so the title is centred on the screen. */
  barBalance: { width: 44 },
  /** Hangs from the top of the body, just under the fixed row. */
  edge: { top: 0 },
});

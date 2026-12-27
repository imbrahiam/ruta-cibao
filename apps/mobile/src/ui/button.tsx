import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import {
  KeyboardStickyView,
  useKeyboardState,
} from "react-native-keyboard-controller";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { useCompactKeyboard } from "./compact-keyboard";
import { Figure } from "./figure";
import { Icon, type IconName } from "./icon";
import { type Haptic, PressableScale } from "./pressable";
import { Text } from "./text";
import {
  CONTROL_CAP,
  curve,
  radius,
  space,
  timing,
  type,
  useTheme,
  withAlpha,
} from "./theme";
import { useToastBottomInset } from "./toast";

/**
 * Set by `FormStep` while its step is submitting: the step's main pill shows
 * its own spinner in place and the other buttons rest, so the page never
 * blanks and the call site does not have to thread `loading` through.
 */
const FormBusy = createContext(false);
export const FormBusyProvider = FormBusy.Provider;

/**
 * Set by a screen that pads its content by the `ActionBar`'s real height
 * (`FormStep`): the bar reports its height here whenever it changes.
 */
const BarHeight = createContext<((height: number) => void) | null>(null);
export const ActionBarHeightProvider = BarHeight.Provider;

/**
 * Set by `FormStep`: the names of the fields still missing, which the
 * `ActionBar` lists above its pills ("Falta: foto, categoría"), so a resting
 * main action always says why.
 */
const FormMissing = createContext<readonly string[]>([]);
export const FormMissingProvider = FormMissing.Provider;

/**
 * Set by the `ActionBar` when it hides the "Falta:" line: the disabled main
 * pill carries that text as its accessibility hint instead.
 */
const MissingHint = createContext<string | undefined>(undefined);

/** How long a pill shows its check after `success` turns on. */
const SUCCESS_HOLD = 900;

/** The fade on the `ActionBar`'s top edge, so content passes under it. */
const FADE_HEIGHT = space.xl;

/** Label, spinner and check cross-fade instead of swapping in one frame. */
const FADE = {
  transitionProperty: "opacity",
  transitionDuration: timing.fast,
  transitionTimingFunction: curve.out,
} as const;

/**
 * The native `PillStyle`: `ink` is the one main action (pine in light, a light
 * pill with a dark label in dark mode, or the colour of the thing it acts on),
 * `tonal` a softer pine, `quiet` a grey slab, `outline` a ring, `danger` a
 * slab with danger ink, `dangerTonal` a danger-tinted slab: the main action
 * of a card whose actions are all destructive (Retirar), never filled.
 */
type PillKind =
  | "ink"
  | "tonal"
  | "outline"
  | "quiet"
  | "danger"
  | "dangerTonal";

type PillButtonProps = {
  label: string;
  onPress?: () => void;
  kind?: PillKind;
  /** 40 pt high instead of 52, for secondary actions and tight rows. */
  compact?: boolean;
  /** Stretches to the container width (default); off leaves it to the parent's alignment. */
  fill?: boolean;
  /** The main action in the colour of what it acts on (a place's tone), not the brand's. */
  tint?: string;
  icon?: IconName;
  /** A glyph of the thing itself (a road sign) in place of `icon`, about 18 pt. */
  leading?: ReactNode;
  /** Tabular digits, for a label that counts (a resend countdown). */
  tabular?: boolean;
  /** Shows a spinner, keeps the width, and blocks a second press. */
  loading?: boolean;
  disabled?: boolean;
  /**
   * A toggle or a pick: on, it rests on the soft pine with a 2 pt pine ring,
   * a pine label and a filled glyph ("Apoyada"); off, it is the `kind`'s pill.
   * Passing it (even `false`) keeps a 2 pt edge, so turning on never moves the
   * content. Leave it out for a plain action.
   */
  selected?: boolean;
  /** A count after the label in tabular figures; it rolls when it changes for the same `countId`. */
  count?: number;
  countId?: string;
  /** `radio` for one answer of a "pick one" row: exposes `checked` instead of `selected`. */
  role?: "button" | "radio";
  /** Turning it on swaps the label for a check for 900 ms (saved, copied). */
  success?: boolean;
  /** None by default: opt in for a committing action (`light`). */
  haptic?: Haptic;
  accessibilityHint?: string;
  testID?: string;
};

/**
 * One pill per view is the main action; the rest are tonal, quiet or outline.
 * Labels are verbs from the catalogue. A disabled main action rests as a quiet
 * slab, not a faded green one.
 */
export function PillButton({
  label,
  onPress,
  kind = "ink",
  compact = false,
  fill = true,
  tint,
  icon,
  leading,
  tabular = false,
  loading: loadingProp = false,
  disabled = false,
  selected,
  count,
  countId,
  role = "button",
  success = false,
  haptic = "none",
  accessibilityHint,
  testID,
}: PillButtonProps) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const formBusy = useContext(FormBusy);
  const loading = loadingProp || (formBusy && kind === "ink");
  const celebrating = useSuccessHold(success);
  const inactive = disabled || loading || (formBusy && kind !== "ink");
  // Every disabled pill rests as the same quiet slab with secondary ink, so
  // it reads as a button that cannot be pressed yet. Fading the kind's own
  // colours instead left a disabled danger pill (red ink on its pale wash at
  // 40 %) nearly invisible, worst in dark.
  // A picked toggle that cannot be pressed (your answer) keeps its pick.
  const off = disabled && selected !== true;
  const missingHint = useContext(MissingHint);
  // A forward glyph follows the label (it points where the action goes); the
  // icon grows with the label, a little less than the text does.
  const trailing = icon === "arrowRight" || icon === "chevronRight";

  const on = selected === true;
  const background = off
    ? kind === "outline"
      ? "transparent"
      : colors.paper3
    : on
      ? colors.brandSoft
      : kind === "ink"
        ? (tint ?? colors.primary)
        : kind === "tonal"
          ? colors.brandSoft
          : kind === "outline"
            ? "transparent"
            : kind === "dangerTonal"
              ? colors.dangerSoft
              : colors.paper3;
  const foreground = off
    ? colors.textSecondary
    : on
      ? colors.accentInk
      : kind === "ink"
        ? tint
          ? colors.onAccent
          : colors.onPrimary
        : kind === "tonal"
          ? colors.brandDeep
          : kind === "outline"
            ? colors.accentInk
            : kind === "danger"
              ? colors.danger
              : kind === "dangerTonal"
                ? colors.dangerInk
                : colors.text;

  const glyph = leading ? (
    leading
  ) : icon ? (
    <Icon
      name={icon}
      size={Math.round((compact ? 16 : 18) * Math.min(fontScale, 1.6))}
      color={foreground}
      weight="semibold"
      filled={on}
    />
  ) : null;

  return (
    <PressableScale
      testID={testID}
      onPress={inactive ? undefined : onPress}
      disabled={inactive}
      haptic={haptic}
      accessibilityRole={role}
      accessibilityLabel={count === undefined ? label : `${label}, ${count}`}
      accessibilityHint={
        accessibilityHint ?? (off && kind === "ink" ? missingHint : undefined)
      }
      accessibilityState={{
        disabled: inactive,
        busy: loading,
        ...(role === "radio" ? { checked: on } : { selected: on }),
      }}
      hitSlop={compact ? 2 : 0}
      containerStyle={fill ? styles.fill : null}
      style={[
        styles.pill,
        {
          minHeight: compact ? 40 : 52,
          paddingHorizontal: compact ? space.md : 22,
          backgroundColor: background,
        },
        kind === "outline" && { borderWidth: 1.5, borderColor: colors.line },
        selected !== undefined && {
          borderWidth: 2,
          borderColor: on
            ? colors.accentInk
            : kind === "outline"
              ? colors.line
              : "transparent",
        },
      ]}
    >
      <Animated.View
        style={[
          styles.content,
          FADE,
          trailing && styles.trailing,
          (loading || celebrating) && styles.hidden,
        ]}
      >
        {glyph}
        <Text
          style={[
            compact ? type.callout : type.heading,
            { color: foreground, fontWeight: "600" },
            tabular && styles.tabular,
          ]}
          numberOfLines={1}
        >
          {label}
        </Text>
        {count === undefined ? null : (
          <Figure
            value={count}
            id={countId}
            size="inline"
            maxScale={CONTROL_CAP}
            tone={
              on
                ? "accent"
                : off
                  ? "secondary"
                  : kind === "ink"
                    ? tint
                      ? "onAccent"
                      : "onPrimary"
                    : "default"
            }
          />
        )}
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        style={[styles.overlay, FADE, !celebrating && styles.hidden]}
      >
        <Icon
          name="check"
          size={compact ? 18 : 22}
          color={foreground}
          weight="semibold"
        />
      </Animated.View>
      {loading ? (
        <ActivityIndicator style={StyleSheet.absoluteFill} color={foreground} />
      ) : null}
    </PressableScale>
  );
}

/** True for `SUCCESS_HOLD` ms each time `success` turns on. */
function useSuccessHold(success: boolean): boolean {
  const [holding, setHolding] = useState(false);
  const previous = useRef(success);
  useEffect(() => {
    const turnedOn = success && !previous.current;
    previous.current = success;
    if (!turnedOn) return;
    setHolding(true);
    const timer = setTimeout(() => setHolding(false), SUCCESS_HOLD);
    return () => clearTimeout(timer);
  }, [success]);
  return holding;
}

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "tertiary"
  | "destructive"
  | "inverse";

type ButtonSize = "lg" | "md" | "sm";

type ButtonProps = Omit<
  PillButtonProps,
  "kind" | "compact" | "fill" | "tint"
> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
};

const KIND: Record<ButtonVariant, PillKind> = {
  primary: "ink",
  secondary: "quiet",
  tertiary: "tonal",
  destructive: "danger",
  inverse: "ink",
};

/**
 * The older button API, now a thin layer over `PillButton` so every button in
 * the app is one component: `primary` is `ink`, `secondary` `quiet`, `tertiary`
 * `tonal`, `destructive` `danger`; `lg` is the full pill, `md` and `sm` compact.
 * New code uses `PillButton`.
 */
export function Button({
  variant = "primary",
  size = "lg",
  block = false,
  ...rest
}: ButtonProps) {
  return (
    <PillButton
      {...rest}
      kind={KIND[variant]}
      compact={size !== "lg"}
      fill={block}
    />
  );
}

/** Room a screen's scroll content leaves for a one-button `ActionBar`, plus the bottom inset. */
export const ACTION_BAR_SPACE = 108;

/**
 * The `ActionBar`'s own bottom padding: the home inset, at least 16. With the
 * keyboard up the bar keeps only 16 of it, so its height minus this plus
 * `space.md` is how much of the bar stands above the keyboard.
 */
export function useActionBarRest(): number {
  return Math.max(useSafeAreaInsets().bottom, space.md);
}

/**
 * The screen's bottom actions: full-width pills pinned to the bottom edge,
 * the main one (`children`) on top and an optional quiet one (`secondary`)
 * under it, as in the system's sheets. Inside a `FormStep` that lists missing
 * fields, one line above the pills says what is missing. It rides 16 pt
 * above the keyboard, so a step's button never hides behind it, and toasts
 * sit above it. Place it as the last child of the screen's root view; it
 * floats over the content, with a short fade so lists scroll under it.
 */
export function ActionBar({
  children,
  secondary,
  onSheet = false,
}: {
  children: ReactNode;
  secondary?: ReactNode;
  /** The bar sits on a sheet's white surface, not on the page. */
  onSheet?: boolean;
}) {
  const { colors } = useTheme();
  const tc = useTranslations("common");
  const bottom = useActionBarRest();
  const ground = onSheet ? colors.background : colors.page;
  const reportHeight = useContext(BarHeight);
  const missing = useContext(FormMissing);
  // On a short window the keyboard leaves no room for the line; the pill is grey.
  const compact = useCompactKeyboard();
  const missingText =
    missing.length > 0 ? tc("missing", { fields: missing.join(", ") }) : "";
  const [height, setHeight] = useState<number | null>(null);
  const keyboard = useKeyboardState((state) =>
    state.isVisible ? state.height : 0,
  );
  // Toasts sit above the bar's solid part, wherever the keyboard put it.
  useToastBottomInset(
    height === null
      ? null
      : height -
          FADE_HEIGHT +
          (keyboard > 0 ? keyboard - bottom + space.md : 0),
  );
  return (
    <KeyboardStickyView
      offset={{ closed: 0, opened: bottom - space.md }}
      style={styles.bar}
      onLayout={(event) => {
        const next = event.nativeEvent.layout.height;
        setHeight((now) =>
          now !== null && Math.abs(now - next) < 0.5 ? now : next,
        );
        reportHeight?.(next);
      }}
    >
      <View
        pointerEvents="none"
        style={[
          styles.fade,
          {
            experimental_backgroundImage: `linear-gradient(180deg, ${withAlpha(ground, 0)} 0%, ${withAlpha(ground, 0.85)} 55%, ${ground} 100%)`,
          },
        ]}
      />
      <View
        style={[
          styles.actions,
          { backgroundColor: ground, paddingBottom: bottom },
        ]}
      >
        {missingText && !compact ? (
          <View style={styles.missing} accessibilityLiveRegion="polite">
            <Icon name="info" size={18} color="textSecondary" />
            <Text variant="callout" tone="secondary" style={styles.missingText}>
              {missingText}
            </Text>
          </View>
        ) : null}
        <MissingHint.Provider
          value={compact ? missingText || undefined : undefined}
        >
          {children}
        </MissingHint.Provider>
        {secondary}
      </View>
    </KeyboardStickyView>
  );
}

const styles = StyleSheet.create({
  tabular: { fontVariant: ["tabular-nums"] },
  bar: { position: "absolute", left: 0, right: 0, bottom: 0 },
  fade: { height: FADE_HEIGHT },
  actions: {
    gap: space.sm,
    paddingHorizontal: space.gutter,
  },
  missing: { flexDirection: "row", alignItems: "center", gap: space.sm },
  missingText: { flex: 1 },
  fill: { alignSelf: "stretch" },
  pill: {
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    borderCurve: "continuous",
  },
  content: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  trailing: { flexDirection: "row-reverse" },
  hidden: { opacity: 0 },
  overlay: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
});

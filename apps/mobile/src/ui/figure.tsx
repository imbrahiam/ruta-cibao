import { type ReactNode, useMemo, useState } from "react";
import {
  type StyleProp,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewStyle,
} from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { useFormatter } from "use-intl";
import { Text } from "./text";
import { curve, type Palette, space, type, useTheme } from "./theme";

type FigureSize = "figure" | "figureSm" | "inline";
/** `onAccent` on a pine fill, `onPrimary` inside the main ink pill (a count). */
type FigureTone = "default" | "secondary" | "accent" | "onAccent" | "onPrimary";

const TONE: Record<FigureTone, keyof Palette> = {
  default: "text",
  secondary: "textSecondary",
  accent: "accentInk",
  onAccent: "onAccent",
  onPrimary: "onPrimary",
};

/** A figure in a row of text reads as a 17/600 value, not a display number. */
const INLINE = {
  fontSize: 17,
  lineHeight: 22,
  fontWeight: "600",
  letterSpacing: -0.35,
} as const;

const STYLE = { figure: type.figure, figureSm: type.figureSm, inline: INLINE };

/** Figures stay on one line, so Dynamic Type may grow them only a little. */
const MAX_SCALE = 1.3;
/** How far a digit travels, in ems, as it rolls in or out. */
const TRAVEL = 0.6;
/** Each changed digit starts this much after the one to its right. */
const STAGGER = 20;
const REDUCED = 120;

type Shown = {
  id: string | undefined;
  value: number;
  text: string;
  /** Bumped on every roll; keys the digits that changed in it. */
  version: number;
  direction: 1 | -1;
  /** The text the last roll left, or null when nothing rolled (mount, recycle). */
  previous: string | null;
};

/**
 * One number and its unit, drawn the same way everywhere (points, counts, a
 * total): the value in tabular figures, the unit beside it on the baseline in
 * 17/500 secondary ink, an optional caption under it. When the value changes
 * for the same `id`, each changed digit rolls: up when it grows, down when it
 * shrinks, the old digit leaving the same way, the last digit first. It never
 * rolls on mount or when a recycled row shows another item. Reduced motion:
 * a short cross-fade.
 */
export function Figure({
  value,
  unit,
  trailing,
  caption,
  size = "figure",
  id,
  tone = "default",
  accessibilityLabel,
  style,
  maxScale = MAX_SCALE,
}: {
  value: number;
  unit?: string;
  /** Beside the unit, on the figure's baseline (a "+1" gained chip). */
  trailing?: ReactNode;
  caption?: string;
  size?: FigureSize;
  /** What the number belongs to; a new id shows its value without rolling. */
  id?: string;
  tone?: FigureTone;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  /** Ceiling for Dynamic Type; defaults to a little growth only. */
  maxScale?: number;
}) {
  const format = useFormatter();
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const { fontScale } = useWindowDimensions();
  const text = format.number(value);

  const [shown, setShown] = useState<Shown>({
    id,
    value,
    text,
    version: 0,
    direction: 1,
    previous: null,
  });
  if (shown.id !== id || shown.value !== value || shown.text !== text) {
    const rolls = shown.id === id && shown.value !== value;
    setShown({
      id,
      value,
      text,
      version: rolls ? shown.version + 1 : shown.version,
      direction: value >= shown.value ? 1 : -1,
      previous: rolls ? shown.text : null,
    });
  }

  const base = STYLE[size];
  const lineHeight = base.lineHeight * Math.min(fontScale, maxScale);
  const travel = base.fontSize * TRAVEL;
  const duration = reduced ? REDUCED : size === "inline" ? 280 : 450;
  const frames = useRollFrames(travel, reduced);
  const ink = colors[TONE[tone]];
  // On a fill the unit and caption take the fill's own ink, not grey.
  const onFill = tone === "onAccent" || tone === "onPrimary";
  const digitStyle = [base, styles.digit, { color: ink }];

  // Columns line up from the last digit, so 9 → 10 adds one on the left.
  const current = [...shown.text];
  const before = shown.previous ? [...shown.previous] : null;
  const width = Math.max(current.length, before?.length ?? 0);
  const columns = Array.from({ length: width }, (_, fromEnd) => {
    const char = current[current.length - 1 - fromEnd] ?? "";
    const old = before ? (before[before.length - 1 - fromEnd] ?? "") : char;
    return { fromEnd, char, old, changed: old !== char };
  }).reverse();

  const spoken =
    accessibilityLabel ??
    [unit ? `${text} ${unit}` : text, caption].filter(Boolean).join(", ");

  return (
    <View
      accessible
      accessibilityLabel={spoken}
      style={[styles.figure, size === "inline" && styles.inline, style]}
    >
      <View style={styles.line}>
        <View style={styles.digits}>
          {columns.map(({ fromEnd, char, old, changed }) => {
            const rolling = changed && shown.previous !== null;
            const motion = rolling
              ? {
                  animationDuration: duration,
                  animationDelay: reduced ? 0 : fromEnd * STAGGER,
                  animationTimingFunction: curve.out,
                }
              : null;
            const up = shown.direction === 1;
            return (
              <View
                key={fromEnd}
                style={[styles.column, { height: lineHeight }]}
              >
                {rolling && old ? (
                  <Animated.Text
                    key={`out-${shown.version}`}
                    maxFontSizeMultiplier={maxScale}
                    style={[
                      digitStyle,
                      styles.leaving,
                      {
                        ...motion,
                        animationName: up ? frames.outUp : frames.outDown,
                        animationFillMode: "forwards",
                      },
                    ]}
                  >
                    {old}
                  </Animated.Text>
                ) : null}
                <Animated.Text
                  key={rolling ? `in-${shown.version}` : "still"}
                  maxFontSizeMultiplier={maxScale}
                  style={[
                    digitStyle,
                    rolling
                      ? {
                          ...motion,
                          animationName: up ? frames.inUp : frames.inDown,
                          animationFillMode: "backwards",
                        }
                      : null,
                  ]}
                >
                  {char}
                </Animated.Text>
              </View>
            );
          })}
        </View>
        {unit ? (
          <Text
            variant="lead"
            weight="500"
            tone="secondary"
            numberOfLines={1}
            maxFontSizeMultiplier={maxScale}
            style={[styles.unit, onFill && { color: ink }]}
          >
            {unit}
          </Text>
        ) : null}
        {trailing}
      </View>
      {caption ? (
        <Text
          variant="callout"
          tone="secondary"
          style={onFill ? { color: ink } : undefined}
        >
          {caption}
        </Text>
      ) : null}
    </View>
  );
}

/** The four keyframes of a roll, kept stable so a re-render never restarts one. */
function useRollFrames(travel: number, reduced: boolean) {
  return useMemo(() => {
    const at = (y: number, opacity: number) => ({
      opacity,
      transform: [{ translateY: reduced ? 0 : y }],
    });
    return {
      inUp: { from: at(travel, 0), to: at(0, 1) },
      inDown: { from: at(-travel, 0), to: at(0, 1) },
      outUp: { from: at(0, 1), to: at(-travel, 0) },
      outDown: { from: at(0, 1), to: at(travel, 0) },
    };
  }, [travel, reduced]);
}

const styles = StyleSheet.create({
  figure: { alignSelf: "flex-start", gap: space.xxs },
  inline: { alignSelf: "center" },
  line: { flexDirection: "row", alignItems: "baseline", gap: 6 },
  digits: { flexDirection: "row", alignItems: "baseline" },
  column: { overflow: "hidden", justifyContent: "center" },
  digit: { fontVariant: ["tabular-nums"] },
  leaving: { position: "absolute", left: 0, right: 0, top: 0 },
  unit: { flexShrink: 0 },
});

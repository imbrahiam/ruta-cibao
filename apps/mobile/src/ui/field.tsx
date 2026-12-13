import {
  type ComponentRef,
  forwardRef,
  type ReactNode,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
  Text as NativeText,
  Pressable,
  StyleSheet,
  TextInput,
  type TextInputProps,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useTranslations } from "use-intl";
import { Icon, type IconName } from "./icon";
import { haptic, PressableScale } from "./pressable";
import { Text } from "./text";
import {
  CONTROL_CAP,
  ease,
  type Palette,
  radius,
  space,
  TYPE_CAP,
  type,
  useTheme,
} from "./theme";

/** What a `ref` on a text input resolves to. */
export type TextInputHandle = ComponentRef<typeof TextInput>;

type FieldProps = Omit<TextInputProps, "style"> & {
  label: string;
  helper?: string;
  error?: string;
  /** Content before the input, e.g. a country code. */
  prefix?: string;
  /** A glyph before the input, for a field that searches or filters. */
  icon?: IconName;
  /**
   * Multiline only: the box takes the rest of its parent's height, as the
   * text of a compose sheet does (the parent must let it grow).
   */
  fill?: boolean;
  /**
   * Multiline only: the box starts one line high (52, as a single-line
   * field) and grows up to this many lines, then scrolls inside. For a short
   * optional note that must not push the sheet past its detent.
   */
  lines?: number;
  /**
   * Multiline only: the box starts this high (pt) instead of 120 plus its
   * padding, and still grows with the text.
   */
  minHeight?: number;
  /**
   * The label is spoken but not drawn: only where the screen's title already
   * names the one field on it (a compose sheet).
   */
  labelHidden?: boolean;
};

/** Multi-line text grows to this share of the window, then scrolls inside. */
const MULTILINE_MAX = 0.4;
/** What a multi-line box adds around its text (its padding, its rings). */
const MULTILINE_CHROME = 32;

/**
 * The one label above a field or a group of fields (photos, a location):
 * 15/600 in full ink.
 */
export function FieldLabel({
  children,
  nativeID,
}: {
  children: string;
  nativeID?: string;
}) {
  return (
    <Text variant="label" nativeID={nativeID}>
      {children}
    </Text>
  );
}

/**
 * The one line under a field that says what is wrong with it: a glyph and the
 * words in danger `callout`, read out when it appears. `Field`, `OtpInput` and
 * a screen's own field wrapper all draw this, so an error reads the same
 * everywhere; `icon` tells a lost connection from a wrong entry.
 */
/**
 * The placeholder a text input shows, stepped clear of the caret. The system
 * draws the caret at the text's origin, which is where the placeholder's
 * first letter also starts, so while a field was empty and focused the
 * blinking caret sat on that letter ("|tu@correo.com"). A sixth-of-an-em
 * space in front moves the placeholder about 3 pt in; typed text still
 * starts at the origin, beside the caret.
 */
export function clearOfCaret(placeholder: string): string;
export function clearOfCaret(
  placeholder: string | undefined,
): string | undefined;
export function clearOfCaret(placeholder: string | undefined) {
  return placeholder ? `\u2006${placeholder}` : placeholder;
}

export function FieldMessage({
  children,
  icon = "alertCircle",
  live = "polite",
}: {
  children: string;
  icon?: IconName;
  live?: "polite" | "assertive";
}) {
  return (
    <View style={styles.message} accessibilityLiveRegion={live}>
      <Icon name={icon} size={18} color="danger" />
      <Text
        variant="callout"
        tone="danger"
        style={styles.messageText}
        // A wrapped message never leaves one word alone on its last line.
        lineBreakStrategyIOS="push-out"
      >
        {children}
      </Text>
    </View>
  );
}

/**
 * A labelled text input, 52 high with a 12 pt radius: a 1 pt border that
 * becomes a 2 pt accent ring while typing, and an inline clear button on
 * single-line inputs. 17pt text so iOS never zooms; the label is visible
 * (never a placeholder standing in for it) unless the screen's title already
 * names the field (`labelHidden`); errors are text, not just
 * a red border. Multi-line text starts 120 high and grows to 40 % of the
 * window, then scrolls inside, so the line being typed stays in view.
 */
/**
 * Where a single-line field's text input sits, with the placeholder drawn
 * under it in the input's own metrics, so both share the box's centre line.
 * A multi-line field keeps the system placeholder on its first line.
 */
export function InputSlot({
  single,
  placeholder,
  scale,
  tone = "textTertiary",
  children,
}: {
  single: boolean;
  placeholder?: string;
  scale?: number | null;
  /** The placeholder's ink. */
  tone?: "textTertiary" | "textSecondary";
  children: ReactNode;
}) {
  const { colors } = useTheme();
  if (!single) return children;
  return (
    <View style={styles.slot}>
      {placeholder ? (
        <NativeText
          numberOfLines={1}
          maxFontSizeMultiplier={scale ?? undefined}
          accessible={false}
          importantForAccessibility="no"
          style={[SINGLE_LINE, styles.placeholder, { color: colors[tone] }]}
        >
          {placeholder}
        </NativeText>
      ) : null}
      {children}
    </View>
  );
}

export const Field = forwardRef<TextInputHandle, FieldProps>(function Field(
  {
    label,
    helper,
    error,
    prefix,
    icon,
    fill = false,
    lines,
    minHeight,
    labelHidden = false,
    onFocus,
    onBlur,
    onChangeText,
    multiline,
    ...input
  },
  ref,
) {
  const { colors } = useTheme();
  const { height: windowHeight, fontScale } = useWindowDimensions();
  const tc = useTranslations("common");
  const [focused, setFocused] = useState(false);
  const inner = useRef<TextInputHandle>(null);
  useImperativeHandle(ref, () => inner.current as TextInputHandle, []);
  const [typed, setTyped] = useState(input.defaultValue ?? "");
  const text = input.value ?? typed;
  const clearable = !multiline && focused && text.length > 0;
  const textContentType =
    input.textContentType ??
    (input.keyboardType === "phone-pad"
      ? "telephoneNumber"
      : input.keyboardType === "email-address"
        ? "emailAddress"
        : undefined);
  const autoComplete =
    input.autoComplete ??
    (textContentType === "telephoneNumber"
      ? "tel-national"
      : textContentType === "emailAddress"
        ? "email"
        : textContentType === "oneTimeCode"
          ? "one-time-code"
          : textContentType === "name"
            ? "name"
            : undefined);
  const surface = fieldSurface(colors, { focused, error: !!error });
  const grow = fill && multiline;
  const lineHeight = type.lead.lineHeight * Math.min(fontScale, TYPE_CAP.lead);

  return (
    <View style={[styles.wrap, grow && styles.grow]}>
      {labelHidden ? null : <FieldLabel>{label}</FieldLabel>}
      <View
        style={[
          styles.box,
          multiline && styles.multiline,
          multiline && minHeight ? { minHeight } : null,
          grow && styles.grow,
          surface,
          // The ring grows inward; the text stays where it was.
          { paddingHorizontal: space.md - FIELD_RING },
        ]}
      >
        {icon ? <Icon name={icon} size={20} color="textSecondary" /> : null}
        {prefix ? (
          <Text tone="secondary" style={styles.prefix}>
            {prefix}
          </Text>
        ) : null}
        {/* One line draws its own placeholder: UIKit sets a text field's
            placeholder 2 pt under its typed text, so it sat off the box's
            centre line while the typed text and the caret were on it. */}
        <InputSlot
          single={!multiline}
          placeholder={!multiline && !text ? input.placeholder : undefined}
          scale={input.maxFontSizeMultiplier}
        >
          <TextInput
            ref={inner}
            {...input}
            placeholder={
              multiline ? clearOfCaret(input.placeholder) : undefined
            }
            onChangeText={(value) => {
              setTyped(value);
              onChangeText?.(value);
            }}
            textContentType={textContentType}
            autoComplete={autoComplete}
            multiline={multiline}
            scrollEnabled={multiline ? true : input.scrollEnabled}
            accessibilityLabel={label}
            accessibilityHint={error ?? helper}
            placeholderTextColor={colors.textTertiary}
            selectionColor={colors.accentInk}
            onFocus={(event) => {
              setFocused(true);
              onFocus?.(event);
            }}
            onBlur={(event) => {
              setFocused(false);
              onBlur?.(event);
            }}
            style={[
              // One line takes the size without the line height: iOS sets the
              // glyphs at the bottom of a taller line box, so the text sat
              // 3.5 pt under the box's centre line, apart from the caret.
              multiline ? type.lead : SINGLE_LINE,
              styles.input,
              multiline && styles.inputMultiline,
              multiline &&
                !grow && {
                  maxHeight: Math.round(windowHeight * MULTILINE_MAX),
                },
              multiline &&
                !!minHeight && { minHeight: minHeight - MULTILINE_CHROME },
              multiline &&
                !!lines && {
                  minHeight: 0,
                  maxHeight: Math.ceil(lineHeight * lines),
                },
              grow && styles.inputFill,
              { color: colors.text },
            ]}
          />
        </InputSlot>
        {clearable ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={tc("clear")}
            // A 24 pt disc, reached from 44 pt around it.
            hitSlop={10}
            onPress={() => {
              inner.current?.clear();
              setTyped("");
              onChangeText?.("");
            }}
            // The card on the grey well, so the disc stays visible.
            style={[styles.clear, { backgroundColor: colors.card }]}
          >
            <Icon
              name="close"
              size={14}
              color="textSecondary"
              weight="semibold"
            />
          </PressableScale>
        ) : null}
      </View>
      {error ? (
        <FieldMessage>{error}</FieldMessage>
      ) : helper ? (
        <Text variant="callout" tone="secondary">
          {helper}
        </Text>
      ) : null}
    </View>
  );
});

/** A wrong code shakes the field: three cycles of 6 pt in 280 ms. */
const SHAKE = 6;
const SHAKE_STEP = 40;

/**
 * Shakes once each time `error` turns on and puts the focus back in `input`,
 * so the keyboard never leaves. Reduced motion: no shake, focus only.
 */
function useErrorShake(
  error: unknown,
  input: { current: TextInputHandle | null },
) {
  const reduced = useReducedMotion();
  const x = useSharedValue(0);
  const failing = Boolean(error);
  const was = useRef(failing);
  useEffect(() => {
    const turnedOn = failing && !was.current;
    was.current = failing;
    if (!turnedOn) return;
    input.current?.focus();
    if (reduced) return;
    const swing = (to: number) => withTiming(to, { duration: SHAKE_STEP });
    x.set(
      withSequence(
        swing(SHAKE),
        swing(-SHAKE),
        swing(SHAKE),
        swing(-SHAKE),
        swing(SHAKE),
        swing(-SHAKE),
        swing(0),
      ),
    );
  }, [failing, reduced, x, input]);
  return useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
}

/**
 * After a wrong code the typed digits stay on screen; the next keystroke
 * starts over: a new digit or a paste replaces them, a backspace clears.
 */
function restartAfterError(previous: string, typed: string): string {
  if (typed.length < previous.length) return "";
  return typed.startsWith(previous) ? typed.slice(previous.length) : typed;
}

type OtpInputProps = {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  label: string;
  /**
   * A wrong code: the cells ring in danger and shake once, the digits stay,
   * focus stays, and a string shows under the cells.
   */
  error?: boolean | string;
  autoFocus?: boolean;
  testID?: string;
};

/**
 * Six cells, empty until typed, with one real input behind them so the
 * system can autofill the code from SMS or email and paste works. The cell
 * the next digit goes into is ringed in the accent.
 */
export function OtpInput({
  value,
  onChange,
  length = 6,
  label,
  error,
  autoFocus,
  testID,
}: OtpInputProps) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const input = useRef<TextInputHandle>(null);
  const shake = useErrorShake(error, input);
  const cells = Array.from({ length }, (_, index) => `digit-${index + 1}`);

  return (
    <View style={styles.otp}>
      <Pressable onPress={() => input.current?.focus()} accessible={false}>
        <Animated.View style={[styles.otpRow, shake]}>
          {cells.map((cell, index) => {
            const active =
              focused && index === Math.min(value.length, length - 1);
            return (
              <View
                key={cell}
                style={[
                  styles.otpCell,
                  fieldSurface(colors, { focused: active, error: !!error }),
                ]}
              >
                <Text
                  variant="title2"
                  weight="600"
                  tabular
                  maxFontSizeMultiplier={CONTROL_CAP}
                >
                  {value[index] ?? ""}
                </Text>
              </View>
            );
          })}
          <TextInput
            ref={input}
            testID={testID}
            value={value}
            onChangeText={(text) => {
              const typed = text.replace(/\D/g, "");
              const digits = (
                error ? restartAfterError(value, typed) : typed
              ).slice(0, length);
              if (digits.length === length && value.length < length) {
                void haptic("selection");
              }
              onChange(digits);
            }}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            // Off while wrong, so the next digit can replace the kept ones.
            maxLength={error ? undefined : length}
            autoFocus={autoFocus}
            caretHidden
            accessibilityLabel={label}
            accessibilityHint={typeof error === "string" ? error : undefined}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            style={styles.otpHidden}
          />
        </Animated.View>
      </Pressable>
      {typeof error === "string" && error ? (
        <FieldMessage>{error}</FieldMessage>
      ) : null}
    </View>
  );
}

type SegmentedFieldProps = {
  /** Spoken by screen readers; the step's headline is the visible label. */
  label: string;
  /** Only the digits typed so far. */
  value: string;
  onChange: (digits: string) => void;
  /**
   * The shape of the entry, `#` for a digit and anything else literal:
   * `######` for a code, `(###) ###-####` for a phone number.
   */
  pattern: string;
  /**
   * An example in the pattern's shape, shown in tertiary ink only while the
   * field is empty (`809 555 0123`).
   */
  placeholder?: string;
  /** Before the digits, on a soft tile inside the box (a country code). */
  prefix?: string;
  /** Takes the system's SMS autofill. */
  oneTimeCode?: boolean;
  /** Called, with a selection tick, when the last digit lands. */
  onComplete?: (digits: string) => void;
  /**
   * Wrong: the border turns danger and the box shakes once; the digits and
   * focus stay, and the next keystroke starts over.
   */
  error?: boolean | string;
  autoFocus?: boolean;
  testID?: string;
};

/**
 * One bordered box for a number made of digits (a phone number, a code). The
 * digits typed so far are grouped by the pattern in full ink, with the app's
 * own caret after the last one; an example shows only while it is empty, so
 * nothing ever reads as already typed. One real input lies on top so autofill,
 * paste and backspace work.
 */
export function SegmentedField({
  label,
  value,
  onChange,
  pattern,
  placeholder,
  prefix,
  oneTimeCode,
  onComplete,
  error,
  autoFocus,
  testID,
}: SegmentedFieldProps) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const input = useRef<TextInputHandle>(null);
  const shake = useErrorShake(error, input);
  const length = [...pattern].filter((char) => char === "#").length;
  // The typed digits in the pattern's groups; a separator appears with the
  // digit after it, never trailing.
  let typed = "";
  let pending = "";
  let used = 0;
  for (const char of pattern) {
    if (char !== "#") {
      pending += char;
      continue;
    }
    if (used >= value.length) break;
    typed += pending + value[used];
    pending = "";
    used += 1;
  }
  const surface = fieldSurface(colors, { focused, error: !!error });

  return (
    <Animated.View
      style={[
        styles.box,
        styles.segmented,
        surface,
        {
          paddingLeft: (prefix ? PREFIX_INSET : space.md) - FIELD_RING,
          paddingRight: space.md - FIELD_RING,
        },
        shake,
      ]}
    >
      {prefix ? (
        <View
          style={[
            styles.prefixTile,
            // The card on the grey well, so the tile stays visible.
            { backgroundColor: colors.card },
          ]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Text
            variant="lead"
            weight="600"
            tone="secondary"
            tabular
            maxFontSizeMultiplier={CONTROL_CAP}
          >
            {prefix}
          </Text>
        </View>
      ) : null}
      <View
        style={styles.segmentedValue}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {typed ? (
          <Text
            variant="lead"
            weight="600"
            tabular
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            maxFontSizeMultiplier={CONTROL_CAP}
            style={styles.segmentedDigits}
          >
            {typed}
          </Text>
        ) : null}
        {focused ? (
          // Remounted on every digit, so it stays solid while typing.
          <Caret key={value.length} color={colors.accentInk} />
        ) : null}
        {!typed && placeholder ? (
          <Text
            variant="lead"
            weight="500"
            tone="tertiary"
            tabular
            numberOfLines={1}
            maxFontSizeMultiplier={CONTROL_CAP}
            style={styles.segmentedDigits}
          >
            {placeholder}
          </Text>
        ) : null}
      </View>
      <TextInput
        ref={input}
        testID={testID}
        value={value}
        onChangeText={(text) => {
          const raw = text.replace(/\D/g, "");
          const entered = error ? restartAfterError(value, raw) : raw;
          // A pasted or autofilled number may carry the country code (+1 809...).
          const digits = (
            prefix && entered.length === length + 1 && entered.startsWith("1")
              ? entered.slice(1)
              : entered
          ).slice(0, length);
          onChange(digits);
          if (digits.length === length && value.length < length) {
            // A tick for the last digit; success waits for the server's answer.
            void haptic("selection");
            onComplete?.(digits);
          }
        }}
        keyboardType="number-pad"
        inputMode="numeric"
        textContentType={oneTimeCode ? "oneTimeCode" : "telephoneNumber"}
        autoComplete={oneTimeCode ? "one-time-code" : "tel-national"}
        autoFocus={autoFocus}
        selectionColor={colors.accentInk}
        caretHidden
        accessibilityLabel={label}
        accessibilityHint={typeof error === "string" ? error : undefined}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={styles.segmentedInput}
      />
    </Animated.View>
  );
}

/** The insertion point of a drawn field: a pine bar that breathes, steady with Reduce Motion. */
function Caret({ color }: { color: string }) {
  const reduced = useReducedMotion();
  // As tall as the digits it follows, at any text size the field allows.
  const { fontScale } = useWindowDimensions();
  const height = Math.round(24 * Math.min(Math.max(fontScale, 1), CONTROL_CAP));
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (reduced) return;
    opacity.set(
      withDelay(
        500,
        withRepeat(
          withTiming(0, { duration: 500, easing: ease.inOut }),
          -1,
          true,
        ),
      ),
    );
  }, [reduced, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return (
    <Animated.View
      style={[styles.caret, { height, backgroundColor: color }, style]}
    />
  );
}

/** The prefix tile sits this far from the box's edges, the same on three sides. */
const PREFIX_INSET = 8;

/**
 * The one surface every input shares (typed fields, the phone and code
 * boxes, the select): a quiet grey well with no line at rest, and a 2 pt ring
 * that says focus (accent) or a failure (danger). The ring is always 2 pt
 * wide (clear at rest), so nothing moves when it shows. A white card on the
 * warm page shouted, and vanished on a white sheet; the well reads as
 * "somewhere to type" on both, in light and dark.
 */
export function fieldSurface(
  colors: Palette,
  { focused = false, error = false }: { focused?: boolean; error?: boolean },
) {
  return {
    backgroundColor: colors.paper3,
    borderColor: error
      ? colors.danger
      : focused
        ? colors.accentInk
        : "transparent",
    borderWidth: FIELD_RING,
  };
}

/** The width of a field's ring, taken off its padding. */
const FIELD_RING = 2;

/**
 * The text style of one typed line: the reading size without a line height.
 * iOS sets a text input's glyphs at the bottom of a taller line box, so a
 * line height pushed the text under the box's centre line, apart from the
 * caret. Every single-line input uses this (the map search field too).
 */
const { lineHeight: _leadLine, ...SINGLE_LINE } = type.lead;
export const INPUT_TEXT = SINGLE_LINE;

const styles = StyleSheet.create({
  wrap: { gap: space.xs + 2 },
  box: {
    minHeight: 52,
    borderRadius: radius.field,
    borderCurve: "continuous",
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  multiline: {
    alignItems: "flex-start",
    // The first line's 24 pt line box sets its glyphs low: 10 pt puts that
    // line where a single-line field's text sits (26 pt under the top edge).
    paddingTop: space.sm + 2,
    paddingBottom: 14,
  },
  prefix: { paddingRight: space.xs },
  segmented: { gap: space.sm + 2 },
  /** Concentric with the box: its radius less the inset. */
  prefixTile: {
    minHeight: 52 - PREFIX_INSET * 2,
    paddingHorizontal: space.sm + 2,
    borderRadius: radius.field - 4,
    borderCurve: "continuous",
    justifyContent: "center",
  },
  segmentedValue: { flex: 1, flexDirection: "row", alignItems: "center" },
  segmentedDigits: { flexShrink: 1 },
  caret: { width: 2, borderRadius: 1, marginHorizontal: 1 },
  /** Transparent and over the box, so a tap anywhere focuses it and the system sees a real input. */
  segmentedInput: {
    ...StyleSheet.absoluteFill,
    color: "transparent",
    opacity: 0.011,
  },
  input: { flex: 1, paddingVertical: space.sm + 4 },
  slot: { flex: 1, alignSelf: "stretch", justifyContent: "center" },
  /** Clear of the caret, which the system draws at the text's origin. */
  placeholder: { position: "absolute", left: 3, right: 0 },
  clear: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  inputMultiline: {
    minHeight: 120,
    textAlignVertical: "top",
    paddingVertical: 0,
  },
  grow: { flex: 1 },
  inputFill: { alignSelf: "stretch", minHeight: 160 },
  otp: { gap: space.sm },
  message: { flexDirection: "row", alignItems: "center", gap: space.sm },
  // Ends short of the field's right edge: a message that ran the full width
  // ("…inténtalo de nuevo.") looked as if it touched the screen's edge.
  messageText: { flex: 1, paddingRight: space.sm },
  otpRow: { flexDirection: "row", gap: space.sm },
  otpCell: {
    flex: 1,
    minHeight: 52,
    borderRadius: radius.field,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  otpHidden: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.011,
    color: "transparent",
  },
});

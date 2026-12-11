import {
  type ComponentRef,
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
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
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useTranslations } from "use-intl";
import { Icon } from "./icon";
import { haptic } from "./pressable";
import { Text } from "./text";
import { radius, space, TYPE_CAP, type, useTheme } from "./theme";

/** What a `ref` on a text input resolves to. */
export type TextInputHandle = ComponentRef<typeof TextInput>;

type FieldProps = Omit<TextInputProps, "style"> & {
  label: string;
  helper?: string;
  error?: string;
  /** Content before the input, e.g. a country code. */
  prefix?: string;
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
/** A multi-line box's padding (16 + 14) and its two 2 pt borders, around the text. */
const MULTILINE_CHROME = 34;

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
 * A labelled text input, 52 high with a 12 pt radius: a 1 pt border that
 * becomes a 2 pt accent ring while typing, and an inline clear button on
 * single-line inputs. 17pt text so iOS never zooms; the label is visible
 * (never a placeholder standing in for it) unless the screen's title already
 * names the field (`labelHidden`); errors are text, not just
 * a red border. Multi-line text starts 120 high and grows to 40 % of the
 * window, then scrolls inside, so the line being typed stays in view.
 */
export const Field = forwardRef<TextInputHandle, FieldProps>(function Field(
  {
    label,
    helper,
    error,
    prefix,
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
  const border = error
    ? colors.danger
    : focused
      ? colors.accentInk
      : colors.fieldBorder;
  const strong = focused || !!error;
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
          {
            borderColor: border,
            borderWidth: strong ? 2 : 1,
            // The border grows inward by 1 pt; keep the text where it was.
            paddingHorizontal: strong ? space.md - 2 : space.md - 1,
          },
        ]}
      >
        {prefix ? (
          <Text tone="secondary" style={styles.prefix}>
            {prefix}
          </Text>
        ) : null}
        <TextInput
          ref={inner}
          {...input}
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
            type.lead,
            styles.input,
            multiline && styles.inputMultiline,
            multiline &&
              !grow && { maxHeight: Math.round(windowHeight * MULTILINE_MAX) },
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
        {clearable ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tc("close")}
            hitSlop={8}
            onPress={() => {
              inner.current?.clear();
              setTyped("");
              onChangeText?.("");
            }}
            style={[styles.clear, { backgroundColor: colors.textDisabled }]}
          >
            <Icon name="close" size={16} color="onStatus" weight="semibold" />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text variant="callout" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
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
                  {
                    borderColor: error
                      ? colors.danger
                      : active
                        ? colors.accentInk
                        : colors.fieldBorder,
                    borderWidth: active || error ? 2 : 1,
                  },
                ]}
              >
                <Text variant="title2" weight="600" tabular>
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
        <View style={styles.otpError} accessibilityLiveRegion="polite">
          <Icon name="alertCircle" size={18} color="danger" />
          <Text variant="callout" tone="danger" style={styles.otpErrorText}>
            {error}
          </Text>
        </View>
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
  /** What an untyped digit shows, in tertiary ink. */
  slot?: string;
  /** Before the digits, inside the box (a country code). */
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
 * One bordered box for a number made of digits (a phone number, a code):
 * typed digits in full ink, the rest of the pattern as a tertiary
 * placeholder ("_" slots, so nothing reads as already typed), one real input
 * on top so autofill, paste and backspace work.
 */
export function SegmentedField({
  label,
  value,
  onChange,
  pattern,
  slot = "_",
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
  let used = 0;
  const cells = [...pattern].map((char, index) => {
    const digit = char === "#";
    const typed = used < value.length;
    const shown = digit ? (value[used] ?? slot) : char;
    if (digit) used += 1;
    return { key: `${index}-${char}`, shown, typed };
  });
  const border = error
    ? colors.danger
    : focused
      ? colors.accentInk
      : colors.fieldBorder;
  const strong = focused || !!error;

  return (
    <Animated.View
      style={[
        styles.box,
        styles.segmented,
        {
          borderColor: border,
          borderWidth: strong ? 2 : 1,
          paddingHorizontal: strong ? space.md - 2 : space.md - 1,
        },
        shake,
      ]}
    >
      {prefix ? (
        <Text variant="lead" weight="600" tabular>
          {prefix}
        </Text>
      ) : null}
      <Text
        variant="lead"
        weight="600"
        tabular
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {cells.map((cell) => (
          <Text
            key={cell.key}
            variant="lead"
            weight="600"
            tone={cell.typed ? "primary" : "tertiary"}
          >
            {cell.shown}
          </Text>
        ))}
      </Text>
      <TextInput
        ref={input}
        testID={testID}
        value={value}
        onChangeText={(text) => {
          const raw = text.replace(/\D/g, "");
          const typed = error ? restartAfterError(value, raw) : raw;
          // A pasted or autofilled number may carry the country code (+1 809...).
          const digits = (
            prefix && typed.length === length + 1 && typed.startsWith("1")
              ? typed.slice(1)
              : typed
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
        accessibilityLabel={label}
        accessibilityHint={typeof error === "string" ? error : undefined}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={styles.segmentedInput}
      />
    </Animated.View>
  );
}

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
    paddingTop: space.sm + 4,
    paddingBottom: 14,
  },
  prefix: { paddingRight: space.xs },
  segmented: { gap: space.sm },
  /** Transparent and over the box, so a tap anywhere focuses it and the system sees a real input. */
  segmentedInput: {
    ...StyleSheet.absoluteFill,
    color: "transparent",
    opacity: 0.011,
  },
  input: { flex: 1, paddingVertical: space.sm + 4 },
  clear: {
    width: 20,
    height: 20,
    borderRadius: 10,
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
  otpError: { flexDirection: "row", alignItems: "center", gap: space.sm },
  otpErrorText: { flex: 1 },
  otpRow: { flexDirection: "row", gap: space.sm },
  otpCell: {
    flex: 1,
    height: 52,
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

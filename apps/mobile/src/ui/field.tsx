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
import { radius, space, type, useTheme } from "./theme";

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
};

/**
 * A labelled text input, 52 high with a 12 pt radius: a 1 pt border that
 * becomes a bright 2 pt one while typing (pine in light, white in dark), and
 * an inline clear button on single-line inputs. 17pt text so iOS never zooms;
 * the label is always visible (never a placeholder standing in for it);
 * errors are text, not just a red border.
 */
export const Field = forwardRef<TextInputHandle, FieldProps>(function Field(
  {
    label,
    helper,
    error,
    prefix,
    fill = false,
    onFocus,
    onBlur,
    onChangeText,
    multiline,
    ...input
  },
  ref,
) {
  const { colors } = useTheme();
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
      ? colors.fieldFocus
      : colors.fieldBorder;
  const strong = focused || !!error;
  const grow = fill && multiline;

  return (
    <View style={[styles.wrap, grow && styles.grow]}>
      <Text variant="label">{label}</Text>
      <View
        style={[
          styles.box,
          multiline && styles.multiline,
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
          accessibilityLabel={label}
          accessibilityHint={error ?? helper}
          placeholderTextColor={colors.textTertiary}
          selectionColor={colors.fieldFocus}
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

type OtpInputProps = {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  label: string;
  /** A wrong code: the cells turn danger and shake once; focus stays. */
  error?: boolean | string;
  autoFocus?: boolean;
  testID?: string;
};

/**
 * One real input behind six drawn cells, so the system can autofill the code
 * from SMS or email and paste works.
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
    <Pressable onPress={() => input.current?.focus()} accessible={false}>
      <Animated.View style={[styles.otpRow, shake]}>
        {cells.map((cell, index) => {
          const char = value[index] ?? "";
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
                      ? colors.fieldFocus
                      : colors.fieldBorder,
                  borderWidth: active || error ? 2 : 1,
                },
              ]}
            >
              <Text variant="title2" weight="600" tabular>
                {char}
              </Text>
            </View>
          );
        })}
        <TextInput
          ref={input}
          testID={testID}
          value={value}
          onChangeText={(text) => {
            const digits = text.replace(/\D/g, "").slice(0, length);
            if (digits.length === length && value.length < length) {
              void haptic("selection");
            }
            onChange(digits);
          }}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          maxLength={length}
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
  /** What an untyped digit shows. */
  slot?: string;
  /** Before the digits, inside the box (a country code). */
  prefix?: string;
  /** Takes the system's SMS autofill. */
  oneTimeCode?: boolean;
  /** Called, with a selection tick, when the last digit lands. */
  onComplete?: (digits: string) => void;
  /** Wrong: the border turns danger and the box shakes once; focus stays. */
  error?: boolean | string;
  autoFocus?: boolean;
  testID?: string;
};

/**
 * One bordered box for a number made of digits (the SMS code, a phone
 * number): typed digits in full ink, the rest of the pattern as a grey
 * placeholder, one real input on top so autofill, paste and backspace work.
 * No row of separate boxes.
 */
export function SegmentedField({
  label,
  value,
  onChange,
  pattern,
  slot = "0",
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
      ? colors.fieldFocus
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
          const typed = text.replace(/\D/g, "");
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
        selectionColor={colors.fieldFocus}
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
  multiline: { alignItems: "flex-start", paddingVertical: space.sm + 4 },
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
    minHeight: 96,
    textAlignVertical: "top",
    paddingVertical: 0,
  },
  grow: { flex: 1 },
  inputFill: { alignSelf: "stretch", minHeight: 160 },
  otpRow: { flexDirection: "row", gap: space.sm, justifyContent: "center" },
  otpCell: {
    width: 48,
    height: 58,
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

import {
  Host as ComposeHost,
  Text as ComposeText,
  SegmentedButton,
  SingleChoiceSegmentedButtonRow,
} from "@expo/ui/jetpack-compose";
import { fillMaxWidth, semantics } from "@expo/ui/jetpack-compose/modifiers";
import { useEffect, useState } from "react";
import { type LayoutRectangle, Platform, StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { haptic, PressableScale } from "./pressable";
import { Text } from "./text";
import { CONTROL_CAP, ease, radius, space, useTheme } from "./theme";

export type SegmentedProps<T extends string> = {
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
};

/**
 * Two to four mutually exclusive choices. iOS draws its own control in both
 * schemes, so light and dark share one size and the selected segment keeps
 * the same clear margin inside the track (the system control's thumb fills
 * its track and cannot be recoloured in dark). Android uses the Material
 * segmented row tinted with the pine ink.
 */
export function Segmented<T extends string>(props: SegmentedProps<T>) {
  if (Platform.OS === "android") return <ComposeSegmented {...props} />;
  return <DrawnSegmented {...props} />;
}

function ComposeSegmented<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: SegmentedProps<T>) {
  const { colors, scheme } = useTheme();
  return (
    <ComposeHost
      matchContents={{ vertical: true }}
      colorScheme={scheme}
      seedColor={colors.accentInk}
      style={styles.host}
    >
      <SingleChoiceSegmentedButtonRow
        modifiers={[
          fillMaxWidth(),
          semantics({ contentDescription: accessibilityLabel }),
        ]}
      >
        {options.map((option) => (
          <SegmentedButton
            key={option.value}
            selected={option.value === value}
            onClick={() => {
              if (option.value === value) return;
              void haptic("selection");
              onChange(option.value);
            }}
          >
            <SegmentedButton.Label>
              <ComposeText>{option.label}</ComposeText>
            </SegmentedButton.Label>
          </SegmentedButton>
        ))}
      </SingleChoiceSegmentedButtonRow>
    </ComposeHost>
  );
}

function DrawnSegmented<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: SegmentedProps<T>) {
  const { colors, scheme } = useTheme();
  const reduced = useReducedMotion();
  const [layouts, setLayouts] = useState<Partial<Record<T, LayoutRectangle>>>(
    {},
  );
  const x = useSharedValue(0);
  const width = useSharedValue(0);

  // The thumb is placed where it belongs when first measured and only glides
  // on a later change, so opening a screen never plays it in.
  const [measured, setMeasured] = useState(false);
  useEffect(() => {
    const layout = layouts[value];
    if (!layout) return;
    if (!measured) {
      x.set(layout.x);
      width.set(layout.width);
      setMeasured(true);
      return;
    }
    const config = { duration: reduced ? 0 : 240, easing: ease.inOut };
    x.set(withTiming(layout.x, config));
    width.set(withTiming(layout.width, config));
  }, [layouts, value, reduced, measured, x, width]);

  const thumb = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }],
    width: width.get(),
  }));

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={[styles.track, { backgroundColor: colors.paper3 }]}
    >
      <Animated.View
        style={[
          styles.thumb,
          { backgroundColor: colors.card },
          scheme === "dark"
            ? { borderWidth: 1, borderColor: colors.line }
            : [styles.thumbLift, { shadowColor: colors.shadow }],
          thumb,
          !measured && styles.unmeasured,
        ]}
      />
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <PressableScale
            key={option.value}
            containerStyle={styles.segment}
            onLayout={(event) => {
              const layout = event.nativeEvent.layout;
              setLayouts((current) => ({ ...current, [option.value]: layout }));
            }}
            onPress={() => onChange(option.value)}
            haptic="selection"
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={option.label}
            style={styles.segmentInner}
          >
            <Text
              variant="callout"
              weight="600"
              tone={selected ? "primary" : "secondary"}
              numberOfLines={1}
              maxFontSizeMultiplier={CONTROL_CAP}
              style={styles.label}
            >
              {option.label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

/** Clear track around the selected segment, the same on every side. */
const INSET = 5;

const styles = StyleSheet.create({
  host: { alignSelf: "stretch" },
  track: {
    flexDirection: "row",
    borderRadius: radius.input,
    borderCurve: "continuous",
    padding: INSET,
  },
  thumb: {
    position: "absolute",
    top: INSET,
    bottom: INSET,
    left: 0,
    borderRadius: radius.input - INSET,
    borderCurve: "continuous",
  },
  /** Light only: the thumb rests a step above the track. */
  thumbLift: {
    shadowOpacity: 0.1,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  unmeasured: { opacity: 0 },
  segment: { flex: 1 },
  label: { fontSize: 15, lineHeight: 20 },
  segmentInner: {
    minHeight: 38,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space.sm,
  },
});

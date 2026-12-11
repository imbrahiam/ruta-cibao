import {
  Host as ComposeHost,
  Text as ComposeText,
  SegmentedButton,
  SingleChoiceSegmentedButtonRow,
} from "@expo/ui/jetpack-compose";
import { fillMaxWidth, semantics } from "@expo/ui/jetpack-compose/modifiers";
import { Host, Text as NativeText, Picker } from "@expo/ui/swift-ui";
import { controlSize, pickerStyle, tag } from "@expo/ui/swift-ui/modifiers";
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
 * Two to four mutually exclusive choices, using each platform's system
 * control tinted with the pine ink (mint in dark), with a selection tick on
 * change. The drawn control is used outside iOS and Android, and on iOS in
 * dark, where the system thumb cannot be recoloured.
 */
export function Segmented<T extends string>(props: SegmentedProps<T>) {
  const { scheme } = useTheme();
  // The system thumb stays mid-grey in dark; the drawn one is a bordered card.
  if (Platform.OS === "ios" && scheme === "light")
    return <NativeSegmented {...props} />;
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

function NativeSegmented<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: SegmentedProps<T>) {
  const { colors, scheme } = useTheme();
  return (
    <Host
      matchContents={{ vertical: true }}
      colorScheme={scheme}
      seedColor={colors.accentInk}
      style={styles.host}
    >
      <Picker
        label={accessibilityLabel}
        selection={value}
        onSelectionChange={(next) => {
          void haptic("selection");
          onChange(next as T);
        }}
        // Large control size: labels reach 15 pt; the regular one reads thin.
        modifiers={[pickerStyle("segmented"), controlSize("large")]}
      >
        {options.map((option) => (
          <NativeText key={option.value} modifiers={[tag(option.value)]}>
            {option.label}
          </NativeText>
        ))}
      </Picker>
    </Host>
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

  useEffect(() => {
    const layout = layouts[value];
    if (!layout) return;
    const config = { duration: reduced ? 0 : 240, easing: ease.inOut };
    x.set(withTiming(layout.x, config));
    width.set(withTiming(layout.width, config));
  }, [layouts, value, reduced, x, width]);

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
          scheme === "dark" && {
            borderWidth: 1,
            borderColor: colors.line,
          },
          thumb,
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

const styles = StyleSheet.create({
  host: { alignSelf: "stretch" },
  track: {
    flexDirection: "row",
    borderRadius: radius.input,
    borderCurve: "continuous",
    padding: 3,
  },
  thumb: {
    position: "absolute",
    top: 3,
    bottom: 3,
    left: 0,
    borderRadius: radius.input - 3,
    borderCurve: "continuous",
  },
  segment: { flex: 1 },
  label: { fontSize: 15, lineHeight: 20 },
  segmentInner: {
    minHeight: 38,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space.sm,
  },
});

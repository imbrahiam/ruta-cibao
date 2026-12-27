import * as Haptics from "expo-haptics";
import { type ReactNode, useState } from "react";
import {
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { curve, motion } from "./theme";

export type Haptic =
  | "selection"
  | "light"
  | "medium"
  | "success"
  | "error"
  | "none";

/**
 * Haptics are punctuation: one per action, on the frame of its visual, and
 * none by default.
 * - `selection`: chips, segmented, radio rows, a marker picked, a code's last
 *   digit, a pager page settling.
 * - `light`: a committing main action at press (send, save, support on,
 *   confirm a location), a cluster opening, the pick-location pin settling.
 * - `success`: the success mark, a code verified, a badge earned. Once.
 * - `error`: a wrong code, a failed submit, an error toast.
 * - none: tab changes, back, close, opening a screen, support off, refresh.
 */
export function haptic(kind: Haptic) {
  switch (kind) {
    case "selection":
      return Haptics.selectionAsync();
    case "light":
      return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    case "medium":
      return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    case "success":
      return Haptics.notificationAsync(
        Haptics.NotificationFeedbackType.Success,
      );
    case "error":
      return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    case "none":
      return undefined;
  }
}

type PressableScaleProps = Omit<PressableProps, "style" | "children"> & {
  style?: StyleProp<ViewStyle>;
  /** Applied to the outer touch area, e.g. flex sizing in a row. */
  containerStyle?: StyleProp<ViewStyle>;
  /** How far it presses in. 0.96 for pills and chips, 0.985 for large cards. */
  scaleTo?: number;
  haptic?: Haptic;
  children: ReactNode;
};

/**
 * Every tappable thing. Feedback lands on press-in (120 ms, 4%), the action on
 * release; a finger that drifts a little does not cancel. No animation runs per
 * frame: two state changes per press drive a native style transition. With
 * reduced motion it dims instead of scaling.
 */
export function PressableScale({
  style,
  containerStyle,
  scaleTo = motion.pressScale,
  haptic: hapticKind = "none",
  onPressIn,
  onPressOut,
  onPress,
  disabled,
  children,
  ...rest
}: PressableScaleProps) {
  const [pressed, setPressed] = useState(false);
  const reduced = useReducedMotion();
  const down = pressed && !disabled;

  return (
    <Pressable
      {...rest}
      disabled={disabled}
      style={containerStyle}
      pressRetentionOffset={16}
      onPressIn={(event) => {
        setPressed(true);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        setPressed(false);
        onPressOut?.(event);
      }}
      onPress={(event) => {
        haptic(hapticKind);
        onPress?.(event);
      }}
    >
      <Animated.View
        style={[
          style,
          {
            transitionProperty: ["transform", "opacity"],
            transitionDuration: 120,
            transitionTimingFunction: curve.out,
            transform: [{ scale: down && !reduced ? scaleTo : 1 }],
            ...(down && reduced ? { opacity: 0.72 } : null),
          },
        ]}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
}

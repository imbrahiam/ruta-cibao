import { useWindowDimensions } from "react-native";
import { useKeyboardState } from "react-native-keyboard-controller";

/** Windows shorter than this (iPhone SE) cannot show a step and the keyboard. */
const SHORT_WINDOW = 700;

/**
 * True while the keyboard is up on a short window. A step then trades its
 * sentence and its large headline for room, so the headline and the field
 * both stay in view above the keyboard.
 */
export function useCompactKeyboard(): boolean {
  const { height } = useWindowDimensions();
  const open = useKeyboardState((state) => state.isVisible);
  return open && height < SHORT_WINDOW;
}

import {
  ActionSheetIOS,
  Alert,
  type AlertButton,
  Appearance,
  Platform,
} from "react-native";
import { palettes } from "./theme";

export type Choice = {
  label: string;
  onPress?: () => void;
  style?: "default" | "cancel" | "destructive";
  /** The choice the question leans to: last (the confirming side) on Android. */
  preferred?: boolean;
};

/* A question is on screen: a second one (a pull and the sheet's own dismiss attempt) is dropped. */
let asking = false;

/**
 * Asks one question with several answers, the way the system does: on iOS an
 * action sheet in the app's accent, anchored to the control that asked (pass
 * its `findNodeHandle`), the destructive answer in red and cancel apart; on
 * Android an alert laid out destructive, cancel, then the preferred answer on
 * the confirming side. Cancel, a tap outside and Android back all end in the
 * cancel choice's `onPress`, then `onDismiss`. One question at a time.
 *
 * Two-button destructive confirmations (sign out, block, delete a download)
 * stay `Alert.alert`; this is for a choice between ways out (discarding typed
 * work, a photo source).
 */
export function askChoice({
  title,
  message,
  choices,
  anchor,
  onDismiss,
}: {
  title: string;
  message?: string;
  choices: readonly Choice[];
  anchor?: number | null;
  onDismiss?: () => void;
}): void {
  if (asking) return;
  asking = true;
  const cancel = choices.find((choice) => choice.style === "cancel");
  const settle = (choice: Choice | undefined) => {
    asking = false;
    choice?.onPress?.();
    if (!choice || choice === cancel) onDismiss?.();
  };

  if (Platform.OS === "ios") {
    const scheme = Appearance.getColorScheme() === "dark" ? "dark" : "light";
    const destructive = choices.flatMap((choice, index) =>
      choice.style === "destructive" ? [index] : [],
    );
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title,
        message,
        options: choices.map((choice) => choice.label),
        ...(cancel ? { cancelButtonIndex: choices.indexOf(cancel) } : null),
        ...(destructive.length > 0
          ? { destructiveButtonIndex: destructive }
          : null),
        anchor: anchor ?? undefined,
        tintColor: palettes[scheme].accentInk,
        userInterfaceStyle: scheme,
      },
      (index) => settle(choices[index]),
    );
    return;
  }

  const rank = (choice: Choice) =>
    choice.style === "destructive"
      ? 0
      : choice.style === "cancel"
        ? 1
        : choice.preferred
          ? 3
          : 2;
  const buttons: AlertButton[] = [...choices]
    .sort((a, b) => rank(a) - rank(b))
    .map((choice) => ({
      text: choice.label,
      style: choice.style ?? "default",
      onPress: () => settle(choice),
    }));
  Alert.alert(title, message, buttons, {
    cancelable: true,
    onDismiss: () => settle(cancel),
  });
}

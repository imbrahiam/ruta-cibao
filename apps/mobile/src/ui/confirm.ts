import {
  ActionSheetIOS,
  Alert,
  type AlertButton,
  Appearance,
  Platform,
} from "react-native";
import { showChoiceDialog } from "./choice-dialog";
import { palettes } from "./theme";

export type Choice = {
  label: string;
  onPress?: () => void;
  style?: "default" | "cancel" | "destructive";
  /** The choice the question leans to: first in the app's Android dialog, last in the system alert. */
  preferred?: boolean;
};

/**
 * When the question on screen was asked: a second one within this window (a
 * pull and the sheet's own dismiss attempt, both at once) is dropped. Past
 * it a new question always goes through, so a question whose answer never
 * came back (its screen dismissed from under it) cannot block leaving. Only
 * the same question is a duplicate: a different one is never dropped.
 */
let asked: { title: string; at: number } | null = null;
const DUPLICATE_MS = 800;
/**
 * The sheet's tint in dark mode: iOS fills a highlighted answer with it under
 * a white label, so the mint ink (1.7:1 under white) is too light. This green
 * keeps 3.2:1 under the white label (17 pt semibold) and 4.4 to 5.4:1 as text
 * on the dark sheet.
 */
const DARK_TINT = "#47A083";

/**
 * Asks one question with several answers, the way the system does: on iOS an
 * action sheet in the app's accent, the destructive answer in red and cancel
 * apart; on Android the app's own Material dialog (`ChoiceDialogHost`) with
 * the preferred answer first, the destructive one in red and cancel last
 * (the system alert if no host is mounted). Cancel, a tap outside and Android back all
 * end in the cancel choice's `onPress`, then `onDismiss`. One question at a
 * time. (The app is iPhone only; an anchor would only apply on iPad.)
 *
 * This is for a choice between ways out (discarding typed work, a photo
 * source); a plain yes or no is `askConfirm`.
 */
export function askChoice({
  title,
  message,
  choices,
  onDismiss,
}: {
  title: string;
  message?: string;
  choices: readonly Choice[];
  onDismiss?: () => void;
}): void {
  const now = Date.now();
  if (asked?.title === title && now - asked.at < DUPLICATE_MS) return;
  const mine = { title, at: now };
  asked = mine;
  const cancel = choices.find((choice) => choice.style === "cancel");
  let settled = false;
  const settle = (choice: Choice | undefined) => {
    // A double tap on a dialog that is still closing answers only once.
    if (settled) return;
    settled = true;
    if (asked === mine) asked = null;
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
        tintColor: scheme === "dark" ? DARK_TINT : palettes.light.accentInk,
        userInterfaceStyle: scheme,
      },
      (index) => settle(choices[index]),
    );
    return;
  }

  const stacked = (choice: Choice) =>
    choice.preferred
      ? 0
      : choice.style === "destructive"
        ? 2
        : choice.style === "cancel"
          ? 3
          : 1;
  const shown = showChoiceDialog({
    title,
    message,
    choices: [...choices]
      .sort((a, b) => stacked(a) - stacked(b))
      .map((choice) => ({
        label: choice.label,
        tone:
          choice.style === "destructive"
            ? "danger"
            : choice.style === "cancel"
              ? "neutral"
              : "accent",
        onPress: () => settle(choice),
      })),
    onDismiss: () => settle(cancel),
  });
  if (shown) return;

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

/**
 * A yes or no (sign out, hide an author, delete a download): the system alert
 * on iOS and the app's own Material dialog on Android, so the question never
 * falls back to the unthemed system one next to the rest of the app. The
 * confirm answer is red when `destructive`; cancel always ends the question.
 */
export function askConfirm({
  title,
  message,
  confirmLabel,
  cancelLabel,
  destructive = false,
  onConfirm,
}: {
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
}): void {
  if (Platform.OS === "android") {
    const shown = showChoiceDialog({
      title,
      message,
      choices: [
        {
          label: confirmLabel,
          tone: destructive ? "danger" : "accent",
          onPress: onConfirm,
        },
        { label: cancelLabel, tone: "neutral", onPress: () => {} },
      ],
      onDismiss: () => {},
    });
    if (shown) return;
  }
  Alert.alert(title, message, [
    { text: cancelLabel, style: "cancel" },
    {
      text: confirmLabel,
      style: destructive ? "destructive" : "default",
      onPress: onConfirm,
    },
  ]);
}

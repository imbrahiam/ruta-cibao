import {
  AlertDialog,
  Column,
  Host as ComposeHost,
  Text as ComposeText,
  TextButton,
} from "@expo/ui/jetpack-compose";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { useTheme } from "./theme";

export type DialogChoice = {
  label: string;
  tone: "accent" | "danger" | "neutral";
  onPress: () => void;
};

export type DialogQuestion = {
  title: string;
  message?: string;
  /** In reading order, top to bottom. */
  choices: readonly DialogChoice[];
  onDismiss: () => void;
};

let present: ((question: DialogQuestion) => void) | null = null;

/**
 * Shows the question in the mounted `ChoiceDialogHost`; false when none is
 * mounted (the caller falls back to the system alert).
 */
export function showChoiceDialog(question: DialogQuestion): boolean {
  if (!present) return false;
  present(question);
  return true;
}

/**
 * Android's answer to an iOS action sheet: a Material 3 dialog in the app's
 * colours, answers stacked at the trailing edge in sentence case, the
 * destructive one in red. Mounted once at the root; draws nothing until asked.
 */
export function ChoiceDialogHost() {
  const { colors, scheme } = useTheme();
  const [question, setQuestion] = useState<DialogQuestion | null>(null);
  useEffect(() => {
    if (Platform.OS !== "android") return;
    present = setQuestion;
    return () => {
      if (present === setQuestion) present = null;
    };
  }, []);
  if (Platform.OS !== "android" || !question) return null;
  const answer = (run: () => void) => {
    setQuestion(null);
    run();
  };
  const tint = {
    accent: colors.accentInk,
    danger: colors.dangerInk,
    neutral: colors.text,
  } as const;
  return (
    <ComposeHost matchContents colorScheme={scheme} seedColor={colors.text}>
      <AlertDialog
        colors={{
          containerColor: colors.card,
          titleContentColor: colors.text,
          textContentColor: colors.textSecondary,
        }}
        onDismissRequest={() => answer(question.onDismiss)}
      >
        <AlertDialog.Title>
          <ComposeText
            style={{
              typography: "headlineSmall",
              fontSize: 24,
              fontWeight: "500",
            }}
            color={colors.text}
          >
            {question.title}
          </ComposeText>
        </AlertDialog.Title>
        {question.message ? (
          <AlertDialog.Text>
            <ComposeText
              style={{ typography: "bodyLarge" }}
              color={colors.textSecondary}
            >
              {question.message}
            </ComposeText>
          </AlertDialog.Text>
        ) : null}
        <AlertDialog.ConfirmButton>
          <Column horizontalAlignment="end">
            {question.choices.map((choice, index) => (
              <TextButton
                // Two answers may share a label.
                // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list of answers
                key={`${index}-${choice.label}`}
                colors={{ contentColor: tint[choice.tone] }}
                onClick={() => answer(choice.onPress)}
              >
                <ComposeText
                  style={{ typography: "labelLarge", fontSize: 16 }}
                  color={tint[choice.tone]}
                >
                  {choice.label}
                </ComposeText>
              </TextButton>
            ))}
          </Column>
        </AlertDialog.ConfirmButton>
      </AlertDialog>
    </ComposeHost>
  );
}

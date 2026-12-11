import { type Href, router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useTranslations } from "use-intl";
import { PillButton } from "@/ui/button";
import { Field } from "@/ui/field";
import { SheetBar } from "@/ui/sheet-header";
import { Text } from "@/ui/text";
import { space, useTheme } from "@/ui/theme";
import { type Decision, MIN_NOTE_LENGTH } from "./review";
import { isDestructive } from "./review-card";

type NoteRequest = {
  title: string;
  action: Decision;
  onSubmit: (note: string) => void;
};

let request: NoteRequest | null = null;

/** Opens the reason sheet; `onSubmit` runs once the sheet has left the screen. */
export function askDecisionNote(next: NoteRequest) {
  request = next;
  router.push("/staff/note" as Href);
}

/** The `staff/note` route: a reason for a decision, typed at full height. */
export function DecisionNoteSheet() {
  const t = useTranslations("gestion");
  const { colors } = useTheme();
  const [asked] = useState(request);
  const [note, setNote] = useState("");
  const submitted = useRef<string | null>(null);
  const mounted = useRef(false);

  // Leaving by any route drops the request. The check runs a tick later so a
  // development remount does not count as leaving.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      setTimeout(() => {
        if (mounted.current) return;
        const value = submitted.current;
        submitted.current = null;
        if (value !== null) asked?.onSubmit(value);
        if (request === asked) request = null;
      }, 0);
    };
  }, [asked]);

  useEffect(() => {
    if (!asked) router.back();
  }, [asked]);

  if (!asked) return null;
  const trimmed = note.trim();
  const ready = trimmed.length >= MIN_NOTE_LENGTH;

  return (
    <View style={[styles.page, { backgroundColor: colors.page }]}>
      <SheetBar
        title={t("noteTitle")}
        action={
          <PillButton
            label={t(`action.${asked.action.label}`)}
            icon="check"
            kind={isDestructive(asked.action.label) ? "danger" : "ink"}
            compact
            fill={false}
            disabled={!ready}
            haptic="light"
            testID="decision-note-confirm"
            onPress={() => {
              submitted.current = trimmed;
              router.back();
            }}
          />
        }
      />
      <KeyboardAwareScrollView
        bottomOffset={space.lg}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <Text tone="secondary">{asked.title}</Text>
        <Field
          label={t("noteTitle")}
          placeholder={t("noteHint")}
          value={note}
          onChangeText={setNote}
          multiline
          numberOfLines={4}
          maxLength={500}
          textAlignVertical="top"
          autoFocus
        />
        {ready ? null : (
          <Text variant="callout" tone="secondary">
            {t("noteMin", { count: MIN_NOTE_LENGTH })}
          </Text>
        )}
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { padding: space.gutter, gap: space.md },
});

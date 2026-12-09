import { Check } from "lucide-react-native";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { PillButton } from "@/ui/button";
import { Field } from "@/ui/field";
import { SheetHeader } from "@/ui/sheet-header";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";
import { type Decision, MIN_NOTE_LENGTH } from "./review";

export function DecisionNote({
  title,
  action,
  onClose,
  onSubmit,
}: {
  title: string;
  action: Decision;
  onClose: () => void;
  onSubmit: (note: string) => void;
}) {
  const t = useTranslations("gestion");
  const { colors } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const [note, setNote] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const trimmed = note.trim();

  return (
    <Modal transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={[styles.overlay, { backgroundColor: colors.scrim }]}
      >
        <View
          accessibilityViewIsModal
          style={[styles.sheet, { backgroundColor: colors.grouped }]}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              styles.content,
              { paddingBottom: Math.max(space.lg, bottom) },
            ]}
          >
            <SheetHeader title={t("noteTitle")} onClose={onClose} />
            <Text tone="secondary">{title}</Text>
            <Field
              label={t("noteTitle")}
              placeholder={t("noteHint")}
              value={note}
              onChangeText={setNote}
              multiline
              numberOfLines={3}
              maxLength={500}
              textAlignVertical="top"
              error={
                submitted && trimmed.length < MIN_NOTE_LENGTH
                  ? t("noteTooShort")
                  : undefined
              }
            />
            <PillButton
              label={t(`action.${action.label}`)}
              icon={Check}
              onPress={() => {
                setSubmitted(true);
                if (trimmed.length >= MIN_NOTE_LENGTH) onSubmit(trimmed);
              }}
            />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    maxHeight: "90%",
    borderTopLeftRadius: radius.panel,
    borderTopRightRadius: radius.panel,
  },
  content: { padding: space.gutter, gap: space.md },
});

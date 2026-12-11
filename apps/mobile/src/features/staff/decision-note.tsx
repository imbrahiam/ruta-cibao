import { Check } from "lucide-react-native";
import { useState } from "react";
import { Modal, StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { ACTION_BAR_SPACE, ActionBar, PillButton } from "@/ui/button";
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
  const ready = trimmed.length >= MIN_NOTE_LENGTH;
  const noteTitle = t("noteTitle");

  return (
    <Modal transparent onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: colors.scrim }]}>
        <View
          accessibilityViewIsModal
          style={[styles.sheet, { backgroundColor: colors.page }]}
        >
          <KeyboardAwareScrollView
            bottomOffset={ACTION_BAR_SPACE}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              styles.content,
              { paddingBottom: ACTION_BAR_SPACE + bottom },
            ]}
          >
            <SheetHeader title={noteTitle} onClose={onClose} />
            <Text tone="secondary">{title}</Text>
            <Field
              label={noteTitle}
              placeholder={t("noteHint")}
              value={note}
              onChangeText={setNote}
              multiline
              numberOfLines={3}
              maxLength={500}
              textAlignVertical="top"
              error={submitted && !ready ? t("noteTooShort") : undefined}
            />
          </KeyboardAwareScrollView>
          <ActionBar>
            <PillButton
              label={t(`action.${action.label}`)}
              icon={Check}
              onPress={() => {
                setSubmitted(true);
                if (ready) onSubmit(trimmed);
              }}
            />
          </ActionBar>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    height: "65%",
    borderTopLeftRadius: radius.panel,
    borderTopRightRadius: radius.panel,
  },
  content: { padding: space.gutter, gap: space.md },
});

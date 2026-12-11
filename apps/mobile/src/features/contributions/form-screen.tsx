import { router, usePreventRemove } from "expo-router";
import { type ReactNode, useRef, useState } from "react";
import { Alert, Platform, StyleSheet, View } from "react-native";
import Animated, { FadeOut, LinearTransition } from "react-native-reanimated";
import { useTranslations } from "use-intl";
import { ActionBar, PillButton } from "@/ui/button";
import { FormStep } from "@/ui/form-step";
import { Icon, type IconName } from "@/ui/icon";
import { Text } from "@/ui/text";
import { timing, useTheme } from "@/ui/theme";

/** The restored-draft notice's tile. */
const NOTICE_TILE = 40;

/**
 * Asks before a form with typed work closes (the close button, a swipe down
 * on the sheet or a pull on its body, Android back): "Guardar y salir" leaves
 * and keeps what was typed on the phone, "Seguir escribiendo" stays, and a
 * destructive "Borrar lo escrito" runs `onDiscard` and leaves. One question at
 * a time: a pull and the sheet's own dismiss attempt can both arrive.
 * `release` lets a successful send leave without asking; `ask` (only while
 * there is work to protect) raises the same question from a pull.
 */
export function useDiscardGuard(active: boolean, onDiscard: () => void) {
  const t = useTranslations("contribute.discard");
  const asking = useRef(false);
  const release = usePreventRemove(active, ({ repeat }) => {
    if (asking.current) return;
    asking.current = true;
    const answer = (then?: () => void) => () => {
      asking.current = false;
      then?.();
    };
    const save = {
      text: t("save"),
      isPreferred: true,
      onPress: answer(repeat),
    };
    const erase = {
      text: t("confirm"),
      style: "destructive" as const,
      onPress: answer(() => {
        onDiscard();
        repeat();
      }),
    };
    // iOS keeps the order given unless one is "cancel" (that one goes last),
    // so the destructive choice stays at the bottom. Android lays the three
    // out left to right as neutral, negative, positive: erasing far left,
    // saving as the confirming action.
    Alert.alert(
      t("title"),
      t("kept"),
      Platform.OS === "ios"
        ? [save, { text: t("keep"), onPress: answer() }, erase]
        : [
            erase,
            { text: t("keep"), style: "cancel", onPress: answer() },
            save,
          ],
      { cancelable: true, onDismiss: answer() },
    );
  });
  return {
    release,
    ask: active ? () => router.back() : undefined,
  };
}

/**
 * Whether the "we kept what you typed" notice still shows: from the moment a
 * draft is restored until the first change to the form.
 */
export function useRestoredNotice(restored: boolean, value: unknown) {
  const [base, setBase] = useState<{ value: unknown } | null>(null);
  const [edited, setEdited] = useState(false);
  if (restored && base === null) setBase({ value });
  else if (restored && base && !edited && base.value !== value) setEdited(true);
  return restored && !edited && (base === null || base.value === value);
}

/**
 * One line above the first field when a form reopens on what was typed last
 * time: a tile, "Recuperamos lo que escribiste" and a quiet "Empezar de
 * nuevo". Shared by every form that keeps a draft.
 */
export function RestoredNotice({ onRestart }: { onRestart: () => void }) {
  const t = useTranslations("contribute.draft");
  const { colors } = useTheme();
  return (
    <Animated.View
      exiting={FadeOut.duration(timing.fast)}
      layout={LinearTransition.duration(timing.base)}
      style={styles.notice}
      accessibilityLiveRegion="polite"
    >
      <View style={[styles.tile, { backgroundColor: colors.brandSoft }]}>
        <Icon name="rotateCcw" size={20} color="accentInk" weight="semibold" />
      </View>
      <Text variant="body" tone="secondary" style={styles.noticeText}>
        {t("title")}
      </Text>
      <PillButton
        label={t("restart")}
        kind="quiet"
        compact
        fill={false}
        onPress={onRestart}
      />
    </Animated.View>
  );
}

/**
 * A form as one step: a close button, the question as a headline, one
 * sentence under it, the fields, and the main pill riding above the keyboard
 * with a line naming what is still missing. When the form reopened on a
 * saved draft, one line on top says so until the first change.
 */
export function FormScreen({
  title,
  lead,
  submit,
  submitIcon,
  sending = false,
  enabled = true,
  missing,
  onSend,
  onPullToDismiss,
  draft,
  children,
}: {
  /** The question the step asks. */
  title: string;
  lead?: string;
  submit: string;
  submitIcon?: IconName;
  sending?: boolean;
  enabled?: boolean;
  /** Names of the fields still missing ("Falta: foto, categoría"). */
  missing?: readonly string[];
  onSend: () => void;
  /** The discard guard's `ask`: a pull on the body asks before leaving. */
  onPullToDismiss?: () => void;
  /** The form's `useFormDraft` state: whether it reopened on a draft, its value, and how to start over. */
  draft?: { restored: boolean; value: unknown; onRestart: () => void };
  children: ReactNode;
}) {
  const notice = useRestoredNotice(draft?.restored ?? false, draft?.value);
  return (
    <FormStep
      title={title}
      lead={lead}
      onExit={() => router.back()}
      busy={sending}
      missing={missing}
      onPullToDismiss={onPullToDismiss}
      actions={
        <ActionBar>
          <PillButton
            label={submit}
            icon={submitIcon}
            disabled={!enabled}
            onPress={onSend}
            haptic="light"
            testID="form-submit"
          />
        </ActionBar>
      }
    >
      {draft && notice ? <RestoredNotice onRestart={draft.onRestart} /> : null}
      {children}
    </FormStep>
  );
}

const styles = StyleSheet.create({
  notice: { flexDirection: "row", alignItems: "center", gap: 12 },
  tile: {
    width: NOTICE_TILE,
    height: NOTICE_TILE,
    borderRadius: 12,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  noticeText: { flex: 1 },
});

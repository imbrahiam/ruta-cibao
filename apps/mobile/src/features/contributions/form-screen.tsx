import { router, usePreventRemove } from "expo-router";
import { type ReactNode, useEffect, useState } from "react";
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  useReducedMotion,
} from "react-native-reanimated";
import { useTranslations } from "use-intl";
import { ActionBar, PillButton } from "@/ui/button";
import { askChoice } from "@/ui/confirm";
import { FormStep } from "@/ui/form-step";
import type { IconName } from "@/ui/icon";
import { haptic } from "@/ui/pressable";
import { Notice, type NoticeTone } from "@/ui/states";
import { timing } from "@/ui/theme";

/**
 * Asks before a form with typed work closes (the close button, a swipe down
 * on the sheet or a pull on its body, Android back), as an action sheet:
 * "Guardar y salir" leaves and
 * keeps what was typed on the phone, a red "Borrar lo escrito" runs
 * `onDiscard` and leaves, and "Seguir escribiendo" stays. `askChoice` keeps it
 * to one question at a time: a pull and the sheet's own dismiss attempt can
 * both arrive. `release` lets a successful send leave without asking; `ask`
 * (only while there is work to protect) raises the same question from a pull.
 * With `kept: false` (an edit that keeps no draft, like the profile) it asks
 * "¿Descartar los cambios?": a red "Descartar cambios" or "Seguir editando".
 */
export function useDiscardGuard(
  active: boolean,
  onDiscard: () => void,
  { kept = true }: { kept?: boolean } = {},
) {
  const t = useTranslations("contribute.discard");
  const release = usePreventRemove(active, ({ repeat }) => {
    const discard = () => {
      onDiscard();
      repeat();
    };
    askChoice(
      kept
        ? {
            title: t("title"),
            message: t("kept"),
            choices: [
              { label: t("save"), preferred: true, onPress: repeat },
              { label: t("confirm"), style: "destructive", onPress: discard },
              { label: t("keep"), style: "cancel" },
            ],
          }
        : {
            title: t("changesTitle"),
            choices: [
              {
                label: t("discardChanges"),
                style: "destructive",
                onPress: discard,
              },
              { label: t("keepEditing"), style: "cancel" },
            ],
          },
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
  const reduced = useReducedMotion();
  return (
    <Animated.View
      entering={reduced ? undefined : FadeIn.duration(timing.fast)}
      exiting={FadeOut.duration(timing.fast)}
      layout={LinearTransition.duration(timing.base)}
    >
      <Notice
        icon="rotateCcw"
        body={t("title")}
        fill="none"
        live="polite"
        action={{ label: t("restart"), icon: "rotate", onPress: onRestart }}
      />
    </Animated.View>
  );
}

/** Why a send did not go out, worded for the person; it stands right above the main pill. */
export type FormFailure = {
  icon: IconName;
  tone: NoticeTone;
  title: string;
  body?: string;
  /**
   * Whether sending again can help (no answer, a server error). A refusal that
   * only a change to the form fixes (a duplicate, outside the province) leaves
   * the pill as it was.
   */
  retry?: boolean;
};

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
  failure,
  testID = "form-submit",
  children,
}: {
  /** The question the step asks. */
  title: string;
  lead?: string;
  submit: string;
  submitIcon?: IconName;
  sending?: boolean;
  enabled?: boolean;
  /** Names of the fields still missing ("Falta: foto, categoría"), from the first render. */
  missing?: readonly string[];
  onSend: () => void;
  /** The discard guard's `ask`: a pull on the body asks before leaving. */
  onPullToDismiss?: () => void;
  /** The form's `useFormDraft` state: whether it reopened on a draft, its value, and how to start over. */
  draft?: { restored: boolean; value: unknown; onRestart: () => void };
  /**
   * The send failed: the line sits above the pill (never below the fold), is
   * read out at once, and the pill turns into "Reintentar" when retrying helps.
   */
  failure?: FormFailure | null;
  testID?: string;
  children: ReactNode;
}) {
  const tc = useTranslations("common");
  const notice = useRestoredNotice(draft?.restored ?? false, draft?.value);
  // A failure is felt as well as read, every time one arrives.
  const failureTitle = failure?.title;
  useEffect(() => {
    if (failureTitle) void haptic("error");
  }, [failureTitle]);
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
          {failure ? (
            <Notice
              icon={failure.icon}
              tone={failure.tone}
              title={failure.title}
              body={failure.body}
              fill="none"
              live="assertive"
              testID={`${testID}-failure`}
            />
          ) : null}
          <PillButton
            label={failure?.retry ? tc("retry") : submit}
            icon={submitIcon}
            disabled={!enabled}
            onPress={onSend}
            haptic="light"
            testID={testID}
          />
        </ActionBar>
      }
    >
      {draft && notice ? <RestoredNotice onRestart={draft.onRestart} /> : null}
      {children}
    </FormStep>
  );
}

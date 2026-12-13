import { type Href, router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import {
  RestoredNotice,
  useDiscardGuard,
  useRestoredNotice,
} from "@/features/contributions/form-screen";
import { useFormDraft } from "@/features/offline/drafts";
import {
  ACTION_BAR_SPACE,
  ActionBar,
  ActionBarHeightProvider,
  PillButton,
  useActionBarRest,
} from "@/ui/button";
import { Field } from "@/ui/field";
import { useScrollEdge } from "@/ui/scroll-edge";
import { SHEET_ROW_INSET, SheetHeader } from "@/ui/sheet-header";
import { space, useTheme } from "@/ui/theme";
import { type Decision, MIN_NOTE_LENGTH } from "./review";
import { isDestructive } from "./review-card";

const NOTE_MAX = 500;
/** A pull past this, from the top, asks to leave (as a form step does). */
const PULL_TO_DISMISS = 60;

type NoteRequest = {
  /** The item's `reviewKey`: the note's draft is kept under it. */
  key: string;
  title: string;
  action: Decision;
  /** Who sent what is being decided: they read the note. */
  requester?: string | null;
  onSubmit: (note: string) => void;
};

let request: NoteRequest | null = null;

/** Opens the reason sheet; `onSubmit` runs once the sheet has left the screen. */
export function askDecisionNote(next: NoteRequest) {
  request = next;
  router.push("/staff/note" as Href);
}

/**
 * The `staff/note` route: why a decision was taken, asked as a question and
 * typed at full height. It says who reads the note, counts the letters still
 * needed, and the confirm rides the keyboard. What is typed is kept as a
 * draft per item and decision, and closing with text asks first, as a form
 * does. Opened with no decision waiting (a remount, a stale link), it shows
 * its header and closes at once.
 */
export function DecisionNoteSheet() {
  const t = useTranslations("gestion");
  const tl = useTranslations("consultations");
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const edge = useScrollEdge();
  const barRest = useActionBarRest();
  const [bar, setBar] = useState(ACTION_BAR_SPACE + insets.bottom);
  const [asked] = useState(request);
  const draft = useFormDraft(
    `note:${asked?.key ?? ""}:${asked?.action.label ?? ""}`,
    "",
  );
  const note = draft.value;
  const restored = useRestoredNotice(draft.restored, note);
  const submitted = useRef<string | null>(null);
  const mounted = useRef(false);
  const pulled = useRef(false);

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

  const trimmed = note.trim();
  const ready = trimmed.length >= MIN_NOTE_LENGTH;
  const guard = useDiscardGuard(
    asked !== null && trimmed.length > 0,
    draft.discard,
  );

  return (
    <View style={[styles.page, { backgroundColor: colors.page }]}>
      <View style={styles.header}>
        <SheetHeader
          title={
            asked
              ? t("noteQuestion", { action: asked.action.label })
              : t("noteTitle")
          }
          lede={
            asked
              ? asked.requester
                ? t("noteLede", { name: asked.requester })
                : t("noteLedeAnyone")
              : undefined
          }
          scrolled={edge.scrolled}
          edgeColor={colors.page}
        />
      </View>
      {asked ? (
        <>
          <KeyboardAwareScrollView
            // The confirm rides the keyboard: the typed line stays above it.
            bottomOffset={bar - barRest + space.md}
            onScroll={edge.onScroll}
            scrollEventThrottle={16}
            keyboardShouldPersistTaps="handled"
            onScrollBeginDrag={() => {
              pulled.current = false;
            }}
            onScrollEndDrag={(event) => {
              if (
                !guard.ask ||
                pulled.current ||
                event.nativeEvent.contentOffset.y >= -PULL_TO_DISMISS
              ) {
                return;
              }
              pulled.current = true;
              guard.ask();
            }}
            contentContainerStyle={[
              styles.content,
              { paddingBottom: bar + space.md },
            ]}
          >
            {restored ? <RestoredNotice onRestart={draft.discard} /> : null}
            <Field
              testID="decision-note-field"
              label={t("noteTitle")}
              value={note}
              onChangeText={draft.set}
              multiline
              maxLength={NOTE_MAX}
              textAlignVertical="top"
              autoFocus
              helper={
                ready
                  ? undefined
                  : tl("lettersLeft", {
                      count: MIN_NOTE_LENGTH - trimmed.length,
                    })
              }
            />
          </KeyboardAwareScrollView>
          <ActionBarHeightProvider
            value={(height) =>
              setBar((now) => (Math.abs(now - height) < 0.5 ? now : height))
            }
          >
            <ActionBar>
              <PillButton
                label={t(`action.${asked.action.label}`)}
                icon="check"
                kind={isDestructive(asked.action.label) ? "dangerTonal" : "ink"}
                disabled={!ready}
                accessibilityHint={
                  ready
                    ? undefined
                    : tl("lettersLeft", {
                        count: MIN_NOTE_LENGTH - trimmed.length,
                      })
                }
                haptic="light"
                testID="decision-note-confirm"
                onPress={() => {
                  submitted.current = trimmed;
                  draft.clear();
                  guard.release();
                  router.back();
                }}
              />
            </ActionBar>
          </ActionBarHeightProvider>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  /** Above the field, so the fade hanging under the header shows. */
  header: {
    zIndex: 1,
    // The close lands on every sheet's header row.
    paddingTop: SHEET_ROW_INSET,
    paddingHorizontal: space.gutter,
  },
  content: { paddingTop: space.md, paddingHorizontal: space.gutter },
});

import { ORPCError } from "@orpc/client";
import { MAX_COMMENT_LENGTH } from "@ruta/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useTranslations } from "use-intl";
import { STATUS_STYLE } from "@/features/consultations/status";
import { errorReason } from "@/features/contributions/error-reason";
import { useDiscardGuard } from "@/features/contributions/form-screen";
import { useFormDraft } from "@/features/offline/drafts";
import { describeProblem } from "@/features/offline/transport";
import { useRequireStepUp } from "@/features/staff/step-up";
import { api, orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import {
  ACTION_BAR_SPACE,
  ActionBar,
  ActionBarHeightProvider,
  FormBusyProvider,
  FormMissingProvider,
  PillButton,
  useActionBarRest,
} from "@/ui/button";
import { GlyphDisc } from "@/ui/category-badge";
import { Field, FieldLabel } from "@/ui/field";
import { haptic } from "@/ui/pressable";
import { useScrollEdge } from "@/ui/scroll-edge";
import { SheetBar } from "@/ui/sheet-header";
import { Notice } from "@/ui/states";
import { Chip } from "@/ui/tags";
import { Text } from "@/ui/text";
import { space, type, useLargeText, useTheme } from "@/ui/theme";

const OFFICIAL_MAX = 2_000;
const OFFICIAL_MIN = 10;
/** "Respondida" first and chosen; "En revisión" last: an update without an answer. */
const OFFICIAL_STATUSES = [
  "answered",
  "resolved",
  "rejected",
  "in_review",
] as const;
type OfficialStatus = (typeof OFFICIAL_STATUSES)[number];
type ReplyDraft = { body: string; status: OfficialStatus };
const BLANK: ReplyDraft = { body: "", status: "answered" };
/** A pull past this, from the top, asks to leave (as a form step does). */
const PULL_TO_DISMISS = 60;
/** Room kept under the focused field for its helper line, as a form step does. */
const HELPER_LINE = type.callout.lineHeight + space.sm;

/**
 * Answering a case, as a neighbour (a public comment) or, for staff, as the
 * ayuntamiento (an official reply that sets the case's status, behind the
 * second-factor gate). A retry of the same text goes out under the same request
 * id, so a reply that arrived before its answer was lost is not posted twice.
 * The sheet bar names it with the close at the trailing edge; "Enviar" is
 * the pinned action at the bottom, and the text takes all the room down to
 * the keyboard so the line being typed stays in view. Staff pick the status the
 * reply leaves the case in from one row of chips above the text. A neighbour
 * is told the comment is public and signed. What is typed is kept as a draft
 * per case, and closing with text asks first, as a form does. Opened with no
 * case (a stale link), it shows its bar and closes at once.
 */
export default function ReplyScreen() {
  const { id, slug, title, official } = useLocalSearchParams<{
    id: string;
    slug: string;
    title: string;
    official?: string;
  }>();
  const isOfficial = official === "1";
  const t = useTranslations("comments");
  const tc = useTranslations("common");
  const tn = useTranslations("consultations");
  const { colors } = useTheme();
  const large = useLargeText();
  const edge = useScrollEdge();
  const barRest = useActionBarRest();
  const [bar, setBar] = useState(ACTION_BAR_SPACE);
  const queryClient = useQueryClient();
  const requireStepUp = useRequireStepUp();
  const draft = useFormDraft<ReplyDraft>(
    `reply:${slug}:${isOfficial ? "official" : "member"}`,
    BLANK,
    { ignore: ["status"] },
  );
  const { body, status: statusAfter } = draft.value;
  /** Why the last send failed: a transport title over its line, or the line alone. */
  const [failure, setFailure] = useState<{
    title?: string;
    body: string;
  } | null>(null);
  const reservation = useRef({ key: "", id: requestId() });
  const pulled = useRef(false);

  const max = isOfficial ? OFFICIAL_MAX : MAX_COMMENT_LENGTH;
  const trimmed = body.trim();
  const long = body.length > max;
  const ready = trimmed.length >= (isOfficial ? OFFICIAL_MIN : 1) && !long;
  const missingCase = !slug || (isOfficial && !id);

  useEffect(() => {
    if (missingCase) router.back();
  }, [missingCase]);

  const idFor = () => {
    const key = `${trimmed}|${isOfficial ? statusAfter : ""}`;
    if (reservation.current.key !== key) {
      reservation.current = { key, id: requestId() };
    }
    return reservation.current.id;
  };

  const send = useMutation({
    mutationFn: async () => {
      const request = idFor();
      if (!isOfficial) {
        await api.comments.create({
          requestId: request,
          kind: "consultation",
          ref: slug,
          body: trimmed,
        });
        return;
      }
      const respond = () =>
        api.consultations.respond({
          requestId: request,
          consultationId: id,
          body: trimmed,
          statusAfter,
        });
      if (!(await requireStepUp())) throw new Cancelled();
      try {
        await respond();
      } catch (error) {
        if (
          !(error instanceof ORPCError) ||
          errorReason(error) !== "staff_step_up_required"
        ) {
          throw error;
        }
        // The fresh window lapsed between the check and the call: once more.
        if (!(await requireStepUp())) throw new Cancelled();
        await respond();
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: orpc.comments.key() });
      void queryClient.invalidateQueries({
        queryKey: orpc.consultations.key(),
      });
      draft.clear();
      guard.release();
      router.back();
    },
    onError: async (error) => {
      if (error instanceof Cancelled) return;
      const copy = await describeProblem(error);
      void haptic("error");
      setFailure(
        copy.title === "errorTitle"
          ? { body: isOfficial ? t("officialReplyFailed") : t("sendFailed") }
          : { title: tc(copy.title), body: tc(copy.body) },
      );
    },
  });

  const guard = useDiscardGuard(
    trimmed.length > 0 && !send.isPending,
    draft.discard,
  );

  const submit = () => {
    setFailure(null);
    send.mutate();
  };

  const statusChips = OFFICIAL_STATUSES.map((item) => (
    <Chip
      key={item}
      role="radio"
      icon={STATUS_STYLE[item].icon}
      label={tn(`statusLabel.${item}`)}
      selected={statusAfter === item}
      onPress={() => draft.set((value) => ({ ...value, status: item }))}
      testID={`reply-status-${item}`}
    />
  ));

  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      <SheetBar
        title={isOfficial ? t("officialReply") : t("participantMode")}
        scrolled={edge.scrolled}
        edgeColor={colors.page}
      />
      {missingCase ? null : (
        <KeyboardAwareScrollView
          // The bar rides on the keyboard: the line being typed and its helper
          // stay above the part of the bar that stands over the keyboard.
          bottomOffset={bar - barRest + space.md + HELPER_LINE}
          onScroll={edge.onScroll}
          scrollEventThrottle={16}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: bar + space.md },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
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
        >
          {title || !isOfficial ? (
            <View style={styles.context}>
              {title ? (
                <View style={styles.case}>
                  <GlyphDisc icon="messageText" size={40} />
                  <View style={styles.caseText}>
                    <Text variant="callout" tone="secondary">
                      {t("replyContext")}
                    </Text>
                    <Text variant="bodyStrong" numberOfLines={1}>
                      {title}
                    </Text>
                  </View>
                </View>
              ) : null}
              {isOfficial ? null : (
                <Notice icon="globe" body={t("publicNote")} fill="none" />
              )}
            </View>
          ) : null}
          {isOfficial ? (
            <View style={styles.statuses}>
              <FieldLabel>{t("statusAfter")}</FieldLabel>
              {large ? (
                // At large text the chips wrap: none waits off-screen.
                <View
                  style={styles.wrap}
                  accessibilityRole="radiogroup"
                  accessibilityLabel={t("statusAfter")}
                >
                  {statusChips}
                </View>
              ) : (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  accessibilityRole="radiogroup"
                  accessibilityLabel={t("statusAfter")}
                  style={styles.chipRow}
                  contentContainerStyle={styles.chips}
                >
                  {statusChips}
                </ScrollView>
              )}
            </View>
          ) : null}
          <Field
            label={isOfficial ? t("replyPlaceholder") : t("fieldLabel")}
            labelHidden={!isOfficial}
            value={body}
            onChangeText={(text) => {
              draft.set((value) => ({ ...value, body: text }));
              setFailure(null);
            }}
            multiline
            fill
            autoFocus
            editable={!send.isPending}
            helper={
              isOfficial && trimmed.length < OFFICIAL_MIN
                ? t("officialMinimum", { count: OFFICIAL_MIN })
                : t("charactersLeft", {
                    count: Math.max(max - body.length, 0),
                  })
            }
            error={long ? t("tooLong", { count: max }) : undefined}
            testID="reply-body"
          />
        </KeyboardAwareScrollView>
      )}
      <ActionBarHeightProvider value={setBar}>
        <FormMissingProvider
          value={trimmed.length === 0 ? [t("missingReply")] : []}
        >
          <FormBusyProvider value={send.isPending}>
            <ActionBar>
              {failure ? (
                <Notice
                  icon="alertCircle"
                  tone="danger"
                  title={failure.title}
                  body={failure.body}
                  fill="none"
                  live="assertive"
                  testID="reply-failure"
                />
              ) : null}
              <PillButton
                icon="send"
                label={failure ? tc("retry") : tc("send")}
                disabled={!ready || missingCase}
                haptic="light"
                onPress={submit}
                testID="reply-send"
              />
            </ActionBar>
          </FormBusyProvider>
        </FormMissingProvider>
      </ActionBarHeightProvider>
    </View>
  );
}

class Cancelled extends Error {}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    flexGrow: 1,
    paddingHorizontal: space.gutter,
    paddingTop: space.xs,
    gap: space.lg,
  },
  context: { gap: space.sm },
  case: { flexDirection: "row", alignItems: "center", gap: space.md },
  caseText: { flex: 1 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  statuses: { gap: space.sm },
  /** The chips run to the sheet's edges and scroll under them. */
  chipRow: { marginHorizontal: -space.gutter },
  chips: { gap: space.sm, paddingHorizontal: space.gutter },
});

import { ORPCError } from "@orpc/client";
import { MAX_COMMENT_LENGTH } from "@ruta/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { STATUS_STYLE } from "@/features/consultations/status";
import { errorReason } from "@/features/contributions/error-reason";
import { useRequireStepUp } from "@/features/staff/step-up";
import { api, orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { PillButton } from "@/ui/button";
import { Field } from "@/ui/field";
import { OptionRow } from "@/ui/list";
import { SheetBar } from "@/ui/sheet-header";
import { Text } from "@/ui/text";
import { space, useTheme } from "@/ui/theme";

const OFFICIAL_MAX = 2_000;
const OFFICIAL_MIN = 10;
const OFFICIAL_STATUSES = [
  "in_review",
  "answered",
  "resolved",
  "rejected",
] as const;
type OfficialStatus = (typeof OFFICIAL_STATUSES)[number];

/**
 * Answering a case, as a neighbour (a public comment) or, for staff, as the
 * ayuntamiento (an official reply that sets the case's status, behind the
 * second-factor gate). A retry of the same text goes out under the same request
 * id, so a reply that arrived before its answer was lost is not posted twice.
 * Laid out like the system's compose sheets: close on the leading edge, "Enviar"
 * on the trailing one, the text below. Staff pick the status the reply leaves
 * the case in from a list of options above the text, so it is never missed.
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
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const requireStepUp = useRequireStepUp();
  const [body, setBody] = useState("");
  const [statusAfter, setStatusAfter] = useState<OfficialStatus>("answered");
  const [failed, setFailed] = useState(false);
  const draft = useRef({ key: "", id: requestId() });

  const max = isOfficial ? OFFICIAL_MAX : MAX_COMMENT_LENGTH;
  const trimmed = body.trim();
  const long = body.length > max;
  const ready = trimmed.length >= (isOfficial ? OFFICIAL_MIN : 1) && !long;

  const idFor = () => {
    const key = `${trimmed}|${isOfficial ? statusAfter : ""}`;
    if (draft.current.key !== key) draft.current = { key, id: requestId() };
    return draft.current.id;
  };

  const send = useMutation({
    mutationFn: async () => {
      const reservation = idFor();
      if (!isOfficial) {
        await api.comments.create({
          requestId: reservation,
          kind: "consultation",
          ref: slug,
          body: trimmed,
        });
        return;
      }
      const respond = () =>
        api.consultations.respond({
          requestId: reservation,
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
      router.back();
    },
    onError: (error) => {
      if (!(error instanceof Cancelled)) setFailed(true);
    },
  });

  const submit = () => {
    setFailed(false);
    send.mutate();
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <SheetBar
        title={isOfficial ? t("officialReply") : t("replyTitle")}
        action={
          <PillButton
            icon="send"
            label={tc("send")}
            compact
            fill={false}
            disabled={!ready}
            loading={send.isPending}
            haptic="light"
            onPress={submit}
            testID="reply-send"
          />
        }
      />
      <KeyboardAwareScrollView
        bottomOffset={space.md}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + space.lg },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        {title ? (
          <Text variant="callout" tone="secondary" numberOfLines={2}>
            {`${t("replyContext")} ${title}`}
          </Text>
        ) : null}
        {isOfficial ? (
          <View style={styles.statuses} accessibilityRole="radiogroup">
            <Text variant="bodyStrong">{t("statusAfter")}</Text>
            {OFFICIAL_STATUSES.map((item) => (
              <OptionRow
                key={item}
                icon={STATUS_STYLE[item].icon}
                label={tn(`statusLabel.${item}`)}
                selected={statusAfter === item}
                onPress={() => setStatusAfter(item)}
                testID={`reply-status-${item}`}
              />
            ))}
          </View>
        ) : null}
        <Field
          label={t("replyPlaceholder")}
          value={body}
          onChangeText={(text) => {
            setBody(text);
            setFailed(false);
          }}
          multiline
          fill
          // Staff see the statuses first; a neighbour starts typing.
          autoFocus={!isOfficial}
          editable={!send.isPending}
          helper={
            isOfficial && trimmed.length < OFFICIAL_MIN
              ? t("officialMinimum", { count: OFFICIAL_MIN })
              : t("charactersLeft", { count: Math.max(max - body.length, 0) })
          }
          error={long ? t("tooLong", { count: max }) : undefined}
          testID="reply-body"
        />
        {failed ? (
          <Text tone="danger" accessibilityLiveRegion="assertive">
            {isOfficial ? t("officialReplyFailed") : t("sendFailed")}
          </Text>
        ) : null}
      </KeyboardAwareScrollView>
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
  statuses: { gap: space.sm },
});

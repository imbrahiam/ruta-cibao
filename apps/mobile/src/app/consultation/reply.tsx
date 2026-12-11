import { ORPCError } from "@orpc/client";
import { MAX_COMMENT_LENGTH } from "@ruta/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Send } from "lucide-react-native";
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
import { ACTION_BAR_SPACE, ActionBar, PillButton } from "@/ui/button";
import { Field } from "@/ui/field";
import { haptic } from "@/ui/pressable";
import { SheetHeader } from "@/ui/sheet-header";
import { Chip } from "@/ui/tags";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";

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
      void haptic("success");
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

  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      <Stack.Screen options={{ sheetCornerRadius: radius.panel }} />
      <KeyboardAwareScrollView
        bottomOffset={ACTION_BAR_SPACE}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: ACTION_BAR_SPACE + insets.bottom },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        <SheetHeader
          title={isOfficial ? t("officialReply") : t("replyTitle")}
          lede={title ? `${t("replyContext")} ${title}` : undefined}
        />
        {isOfficial ? (
          <View style={styles.statuses}>
            <Text variant="bodyStrong">{t("statusAfter")}</Text>
            <View style={styles.chips}>
              {OFFICIAL_STATUSES.map((item) => (
                <Chip
                  key={item}
                  label={tn(`statusLabel.${item}`)}
                  icon={STATUS_STYLE[item].icon}
                  selected={statusAfter === item}
                  onPress={() => setStatusAfter(item)}
                />
              ))}
            </View>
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
          autoFocus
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
      <ActionBar>
        <PillButton
          icon={Send}
          label={tc("send")}
          disabled={!ready}
          loading={send.isPending}
          onPress={() => {
            setFailed(false);
            send.mutate();
          }}
          testID="reply-send"
        />
      </ActionBar>
    </View>
  );
}

class Cancelled extends Error {}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: space.gutter, gap: space.lg },
  statuses: { gap: 10 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});

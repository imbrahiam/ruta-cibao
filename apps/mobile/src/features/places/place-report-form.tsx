import type { ReportPlaceInput } from "@ruta/contracts";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { useMe, useMemberAction } from "@/features/auth/session";
import { isNetworkError } from "@/features/offline/fallback";
import { enqueueOutbox } from "@/features/offline/outbox";
import { api, orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { queryClient } from "@/lib/query";
import { ACTION_BAR_SPACE, ActionBar, PillButton } from "@/ui/button";
import { Field } from "@/ui/field";
import type { IconName } from "@/ui/icon";
import { OptionRow } from "@/ui/list";
import { SheetHeader } from "@/ui/sheet-header";

import { metrics, space, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";

const REASONS = [
  "incorrect_information",
  "closed",
  "duplicate",
  "wrong_location",
  "other",
] as const;
type Reason = (typeof REASONS)[number];

const REASON_ICON: Record<Reason, IconName> = {
  incorrect_information: "pencil",
  closed: "lock",
  duplicate: "copy",
  wrong_location: "pinOff",
  other: "helpCircle",
};

export function PlaceReportForm({
  placeId,
  onSent,
}: {
  placeId: string;
  onSent: () => void;
}) {
  const t = useTranslations();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const asMember = useMemberAction();
  const { signedIn } = useMe();
  const [reason, setReason] = useState<Reason | null>(null);
  const [details, setDetails] = useState("");
  const [id] = useState(requestId);
  const [attempted, setAttempted] = useState(false);
  const invalid = reason === "other" && details.trim().length < 10;
  const report = useMutation({
    networkMode: "always",
    mutationFn: async (input: ReportPlaceInput) => {
      const viewer = queryClient.getQueryData(orpc.me.get.queryKey());
      try {
        await api.places.report(input);
        return "sent";
      } catch (error) {
        if (
          !isNetworkError(error) ||
          viewer?.kind !== "member" ||
          !viewer.userId
        )
          throw error;
        await enqueueOutbox({
          userId: viewer.userId,
          procedure: "places.report",
          input,
        });
        return "queued";
      }
    },
    onSuccess: (result) => {
      toast.show(
        result === "queued"
          ? {
              title: t("offline.queuedToast"),
              body: t("offline.queuedToastBody"),
            }
          : { title: t("place.reportSent"), body: t("place.reportSentBody") },
      );
      void queryClient.invalidateQueries({
        queryKey: orpc.places.contributions.key(),
      });
      onSent();
    },
    onError: () =>
      toast.show({
        title: t("common.errorTitle"),
        body: t("common.errorBody"),
        tone: "error",
      }),
  });

  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      <KeyboardAwareScrollView
        bottomOffset={ACTION_BAR_SPACE}
        contentContainerStyle={{
          paddingLeft: insets.left,
          paddingRight: insets.right,
          paddingBottom: ACTION_BAR_SPACE + insets.bottom + space.lg,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.content}>
          <SheetHeader title={t("place.reportTitle")} />
          <View style={styles.reasons}>
            {REASONS.map((item) => (
              <OptionRow
                key={item}
                icon={REASON_ICON[item]}
                label={t(`place.reasons.${item}`)}
                selected={reason === item}
                onPress={() => setReason(item)}
                testID={`report-reason-${item}`}
              />
            ))}
          </View>
          <Field
            label={t("place.reportDetails")}
            helper={reason === "other" ? undefined : t("common.optional")}
            value={details}
            onChangeText={setDetails}
            multiline
            maxLength={500}
            error={
              attempted && invalid
                ? t("place.reportDetailsRequired")
                : undefined
            }
          />
        </View>
      </KeyboardAwareScrollView>
      <ActionBar>
        <PillButton
          label={t("common.send")}
          icon="send"
          disabled={!reason}
          loading={report.isPending}
          onPress={() => {
            setAttempted(true);
            if (!reason || invalid) return;
            const send = () =>
              report.mutate({
                requestId: id,
                placeId,
                reason,
                details: details.trim() || undefined,
              });
            if (signedIn) send();
            else asMember(send);
          }}
        />
      </ActionBar>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    width: "100%",
    maxWidth: metrics.form,
    alignSelf: "center",
    gap: space.lg,
    padding: space.gutter,
  },
  reasons: { gap: space.xs },
});

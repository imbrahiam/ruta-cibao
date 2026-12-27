import type { ReportPlaceInput } from "@ruta/contracts";
import { useMutation } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslations } from "use-intl";
import { useMemberAction } from "@/features/auth/session";
import { isNetworkError } from "@/features/offline/fallback";
import { enqueueOutbox } from "@/features/offline/outbox";
import { safetyErrorKey } from "@/features/safety/errors";
import { type ReportReason, ReportSheet } from "@/features/safety/report-sheet";
import { api, orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { queryClient } from "@/lib/query";
import { useToast } from "@/ui/toast";

const REASONS = [
  { id: "incorrect_information", icon: "pencil" },
  { id: "closed", icon: "xCircle" },
  { id: "duplicate", icon: "stack" },
  { id: "wrong_location", icon: "pinOff" },
  { id: "other", icon: "helpCircle" },
] as const;

/**
 * Something about a place is wrong. Without signal a signed-in member's report
 * waits in the outbox and goes out when the connection is back.
 */
export default function ReportPlaceSheet() {
  const { placeId } = useLocalSearchParams<{ placeId: string }>();
  const t = useTranslations();
  const toast = useToast();
  const asMember = useMemberAction();
  const [id] = useState(requestId);

  // Opened with no place (a stale link): close instead of asking.
  useEffect(() => {
    if (!placeId) router.back();
  }, [placeId]);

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
      router.back();
    },
  });

  const reasons: ReportReason<(typeof REASONS)[number]["id"]>[] = REASONS.map(
    (item) => ({ ...item, label: t(`place.reasons.${item.id}`) }),
  );

  return (
    <ReportSheet
      title={t("place.reportTitle")}
      reasons={reasons}
      detailsRequiredFor="other"
      sending={report.isPending}
      error={
        report.isError
          ? t(
              `safety.errors.${
                isNetworkError(report.error)
                  ? "offline"
                  : safetyErrorKey(report.error)
              }`,
            )
          : null
      }
      onSubmit={({ reason, details }) => {
        if (!placeId) return;
        const send = () =>
          report.mutate({ requestId: id, placeId, reason, details });
        asMember(send);
      }}
    />
  );
}

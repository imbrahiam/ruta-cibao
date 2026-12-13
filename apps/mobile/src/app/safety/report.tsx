import type { ContentTarget } from "@ruta/contracts";
import { useMutation } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslations } from "use-intl";
import { isNetworkError } from "@/features/offline/fallback";
import { safetyErrorKey } from "@/features/safety/errors";
import { type ReportReason, ReportSheet } from "@/features/safety/report-sheet";
import { orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { useToast } from "@/ui/toast";

const REASONS = [
  { id: "abuse", icon: "megaphone" },
  { id: "personal_information", icon: "lock" },
  { id: "unsafe", icon: "shieldAlert" },
  { id: "other", icon: "helpCircle" },
] as const;

/** Why someone's contribution should be reviewed by their municipality's team. */
export default function ReportContentSheet() {
  const { kind, ref } = useLocalSearchParams<{
    kind: ContentTarget["kind"];
    ref: string;
  }>();
  const t = useTranslations("safety");
  const toast = useToast();
  // One id per opened sheet: a retry after a lost reply is the same report.
  const [id] = useState(requestId);
  const missingTarget = !kind || !ref;

  // Opened with nothing to report (a stale link): close instead of asking.
  useEffect(() => {
    if (missingTarget) router.back();
  }, [missingTarget]);

  const report = useMutation(
    orpc.safety.report.mutationOptions({
      onSuccess: () => {
        toast.show({ title: t("report.sent"), body: t("report.sentHint") });
        router.back();
      },
    }),
  );

  // Opened with nothing to report: the effect above closes it, draw nothing.
  if (missingTarget) return null;

  const reasons: ReportReason<(typeof REASONS)[number]["id"]>[] = REASONS.map(
    (item) => ({ ...item, label: t(`reasons.${item.id}`) }),
  );

  return (
    <ReportSheet
      title={t("report.title")}
      reasons={reasons}
      sending={report.isPending}
      error={
        report.isError
          ? t(
              `errors.${
                isNetworkError(report.error)
                  ? "offline"
                  : safetyErrorKey(report.error)
              }`,
            )
          : null
      }
      onSubmit={({ reason, details }) => {
        if (missingTarget) return;
        report.mutate({
          requestId: id,
          target: { kind, ref },
          reason,
          details,
        });
      }}
    />
  );
}

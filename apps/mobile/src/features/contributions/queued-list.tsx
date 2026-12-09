import { CircleX, Clock } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { useTranslations } from "use-intl";
import { useOutbox } from "@/features/offline/outbox";
import { ListRow, ListSection } from "@/ui/list";
import { useToast } from "@/ui/toast";

/** What is saved on this phone and still waiting for a signal. */
export function QueuedContributions() {
  const t = useTranslations("offline");
  const tc = useTranslations("common");
  const outbox = useOutbox();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const act = async (id: string, action: "retry" | "remove") => {
    setBusy(id);
    try {
      if (action === "retry") await outbox.retry(id);
      else await outbox.remove(id);
    } catch {
      toast.show({
        title: tc("errorTitle"),
        body: tc("errorBody"),
        tone: "error",
      });
    } finally {
      setBusy(null);
    }
  };
  if (outbox.items.length === 0) return null;
  return (
    <ListSection title={t("outboxSection")}>
      {outbox.items.map((item) => {
        const reason = item.errorReason;
        const explanation =
          reason === "stale_report" ||
          reason === "duplicate" ||
          reason === "municipality_mismatch" ||
          reason === "outside_province" ||
          reason === "invalid_street" ||
          reason === "unauthenticated"
            ? t(`outboxErrors.${reason}`)
            : item.blocked
              ? t("outboxErrors.generic")
              : null;
        return (
          <View key={item.requestId}>
            <ListRow
              title={item.title}
              subtitle={[
                item.blocked
                  ? t("outboxStatusBlocked")
                  : t("outboxStatusWaiting"),
                explanation,
              ]
                .filter(Boolean)
                .join(". ")}
              icon={item.blocked ? CircleX : Clock}
            />
            {reason !== "stale_report" ? (
              <ListRow
                title={t("outboxRetryAction")}
                onPress={
                  busy || outbox.flushing
                    ? undefined
                    : () => void act(item.requestId, "retry")
                }
              />
            ) : null}
            <ListRow
              title={t("outboxRemoveAction")}
              destructive
              onPress={
                busy || outbox.flushing
                  ? undefined
                  : () => void act(item.requestId, "remove")
              }
            />
          </View>
        );
      })}
    </ListSection>
  );
}

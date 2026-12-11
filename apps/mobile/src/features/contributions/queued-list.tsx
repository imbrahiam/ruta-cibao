import { CircleAlert, CloudOff, RotateCw, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { useOutbox } from "@/features/offline/outbox";
import { PillButton } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { ActivityRow, GroupHeader } from "@/ui/list";
import { StatusTag } from "@/ui/tags";
import { useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";

const TILE = 48;

/** What is saved on this phone and still waiting for a signal. */
export function QueuedContributions() {
  const t = useTranslations("offline");
  const tc = useTranslations("common");
  const { colors } = useTheme();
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
  const locked = busy !== null || outbox.flushing;
  return (
    <View>
      <GroupHeader title={t("outboxSection")} first />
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
              : undefined;
        const status = item.blocked
          ? t("outboxStatusBlocked")
          : t("outboxStatusWaiting");
        return (
          <View key={item.requestId}>
            <ActivityRow
              title={item.title}
              meta={explanation}
              accessibilityLabel={[item.title, status, explanation]
                .filter(Boolean)
                .join(". ")}
              leading={
                <View
                  style={[
                    styles.tile,
                    {
                      backgroundColor: item.blocked
                        ? colors.dangerSoft
                        : colors.warningSoft,
                    },
                  ]}
                >
                  <Icon
                    as={item.blocked ? CircleAlert : CloudOff}
                    size={22}
                    color={item.blocked ? "dangerInk" : "warningInk"}
                  />
                </View>
              }
              trailing={
                <StatusTag
                  label={status}
                  tone={item.blocked ? "danger" : "warning"}
                  icon={item.blocked ? CircleAlert : CloudOff}
                />
              }
            />
            <View style={styles.actions}>
              {reason !== "stale_report" ? (
                <View style={styles.action}>
                  <PillButton
                    label={t("outboxRetryAction")}
                    kind="tonal"
                    compact
                    fill={false}
                    icon={RotateCw}
                    disabled={locked}
                    onPress={() => void act(item.requestId, "retry")}
                  />
                </View>
              ) : null}
              <View style={styles.action}>
                <PillButton
                  label={t("outboxRemoveAction")}
                  kind="danger"
                  compact
                  fill={false}
                  icon={Trash2}
                  disabled={locked}
                  onPress={() => void act(item.requestId, "remove")}
                />
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    width: TILE,
    height: TILE,
    borderRadius: TILE * 0.3,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  /** Under the row's text, in line with it: tile 48 plus the 14 gap. */
  actions: { flexDirection: "row", gap: 8, paddingLeft: TILE + 14 },
  action: { flexShrink: 1 },
});

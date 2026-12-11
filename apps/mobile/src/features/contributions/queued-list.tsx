import * as Network from "expo-network";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeOut, LinearTransition } from "react-native-reanimated";
import { useTranslations } from "use-intl";
import { useOutbox } from "@/features/offline/outbox";
import { transportProblem } from "@/features/offline/transport";
import { PillButton } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { ActivityRow, GroupHeader } from "@/ui/list";
import { StatusTag } from "@/ui/tags";
import { timing, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";

const TILE = 48;

/**
 * What is saved on this phone and still waiting for a signal. A row that is
 * sent or removed fades out and the rest close the gap.
 */
export function QueuedContributions() {
  const t = useTranslations("offline");
  const tc = useTranslations("common");
  const { colors } = useTheme();
  const outbox = useOutbox();
  const noSignal = Network.useNetworkState().isInternetReachable === false;
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const act = async (id: string, action: "retry" | "remove") => {
    setBusy(id);
    try {
      if (action === "retry") await outbox.retry(id);
      else await outbox.remove(id);
    } catch (error) {
      const problem = await transportProblem(error);
      toast.show(
        problem === "offline"
          ? { title: tc("offline"), body: tc("offlineBody"), tone: "error" }
          : problem === "serverDown"
            ? {
                title: tc("serverDown"),
                body: tc("serverDownBody"),
                tone: "error",
              }
            : {
                title: tc("errorTitle"),
                body: tc("errorBody"),
                tone: "error",
              },
      );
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
          : noSignal
            ? t("outboxStatusWaitingSignal")
            : t("outboxStatusWaiting");
        return (
          <Animated.View
            key={item.requestId}
            layout={LinearTransition.duration(timing.base)}
            exiting={FadeOut.duration(timing.fast)}
          >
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
                    name={item.blocked ? "alertCircle" : "cloudOff"}
                    size={22}
                    color={item.blocked ? "dangerInk" : "warningInk"}
                  />
                </View>
              }
              trailing={
                <StatusTag
                  label={status}
                  tone={item.blocked ? "danger" : "warning"}
                  icon={item.blocked ? "alertCircle" : "clock"}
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
                    icon="rotate"
                    haptic="light"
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
                  icon="trash"
                  haptic="light"
                  disabled={locked}
                  onPress={() => void act(item.requestId, "remove")}
                />
              </View>
            </View>
          </Animated.View>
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

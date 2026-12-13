import * as Network from "expo-network";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeOut, LinearTransition } from "react-native-reanimated";
import { useTranslations } from "use-intl";
import { useOutbox } from "@/features/offline/outbox";
import { describeProblem } from "@/features/offline/transport";
import { PillButton } from "@/ui/button";
import { Icon } from "@/ui/icon";
import {
  ACTIVITY_LEAD,
  ActivityRow,
  GroupHeader,
  ROW_GAP,
  RowGroup,
} from "@/ui/list";
import { StatusTag } from "@/ui/tags";
import { space, timing, useLargeText, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";

/** How long the red "Descartar" waits for its second tap. */
const CONFIRM_WINDOW = 4000;

/** The failures the queue explains in words of their own; anything else blocked reads as generic. */
const EXPLAINED = [
  "stale_report",
  "duplicate",
  "municipality_mismatch",
  "outside_province",
  "invalid_street",
  "unauthenticated",
] as const;
type Explained = (typeof EXPLAINED)[number];
const isExplained = (reason: string | null | undefined): reason is Explained =>
  !!reason && (EXPLAINED as readonly string[]).includes(reason);

/**
 * What is saved on this phone and still waiting for a signal. A row that is
 * sent or removed fades out and the rest close the gap.
 */
export function QueuedContributions() {
  const t = useTranslations("offline");
  const tc = useTranslations("common");
  const { colors } = useTheme();
  const large = useLargeText();
  const outbox = useOutbox();
  const noSignal = Network.useNetworkState().isInternetReachable === false;
  const toast = useToast();
  const [busy, setBusy] = useState<{
    id: string;
    action: "retry" | "remove";
  } | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  useEffect(() => {
    if (!confirming) return;
    const timer = setTimeout(() => setConfirming(null), CONFIRM_WINDOW);
    return () => clearTimeout(timer);
  }, [confirming]);
  const act = async (id: string, action: "retry" | "remove") => {
    setBusy({ id, action });
    setConfirming(null);
    try {
      if (action === "retry") await outbox.retry(id);
      else await outbox.remove(id);
    } catch (error) {
      const copy = await describeProblem(error);
      toast.show({
        title: tc(copy.title),
        body: tc(copy.body),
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
      <GroupHeader title={t("outboxSection")} />
      <RowGroup>
        {outbox.items.map((item) => {
          const reason = item.errorReason;
          const working = busy?.id === item.requestId ? busy.action : null;
          const explanation = isExplained(reason)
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
                testID={`queued-${item.requestId}`}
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
                  />
                }
              />
              <View style={[styles.actions, large && styles.actionsLarge]}>
                {reason !== "stale_report" ? (
                  <View style={styles.action}>
                    <PillButton
                      label={t("outboxRetryAction")}
                      kind="tonal"
                      compact
                      fill={false}
                      icon="rotate"
                      haptic="light"
                      loading={working === "retry"}
                      disabled={locked}
                      onPress={() => void act(item.requestId, "retry")}
                      testID={`queued-retry-${item.requestId}`}
                    />
                  </View>
                ) : null}
                <View style={styles.action}>
                  {/* Throwing saved work away asks twice: the first tap arms it. */}
                  <PillButton
                    label={t("outboxRemoveAction")}
                    kind={confirming === item.requestId ? "danger" : "quiet"}
                    compact
                    fill={false}
                    icon="trash"
                    haptic={confirming === item.requestId ? "light" : "none"}
                    loading={working === "remove"}
                    disabled={locked}
                    onPress={() =>
                      confirming === item.requestId
                        ? void act(item.requestId, "remove")
                        : setConfirming(item.requestId)
                    }
                    testID={`queued-remove-${item.requestId}`}
                  />
                </View>
              </View>
            </Animated.View>
          );
        })}
      </RowGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    width: ACTIVITY_LEAD,
    height: ACTIVITY_LEAD,
    borderRadius: ACTIVITY_LEAD * 0.3,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  /** Under the row's text, in line with it: the lead plus the gap. At large text they wrap and start at the edge. */
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
    paddingLeft: space.md + ACTIVITY_LEAD + ROW_GAP,
    paddingRight: space.md,
    paddingBottom: space.md,
  },
  actionsLarge: { paddingLeft: space.md },
  action: { flexShrink: 1 },
});

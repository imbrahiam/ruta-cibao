import * as Network from "expo-network";
import { Stack } from "expo-router";
import { useState } from "react";
import { Alert, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFormatter, useTranslations } from "use-intl";
import {
  type OutboxItem,
  type OutboxProcedure,
  useOutbox,
} from "@/features/offline/outbox";
import { useOfflineStatus } from "@/features/offline/store";
import { api } from "@/lib/api";
import { ACTION_BAR_SPACE, ActionBar, Button, PillButton } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { ListRow, ListSection } from "@/ui/list";
import { Skeleton } from "@/ui/states";
import { Card } from "@/ui/surfaces";
import { Badge } from "@/ui/tags";
import { Text } from "@/ui/text";
import { metrics, radius, space, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";

const PROCEDURE_KEY: Record<
  OutboxProcedure,
  | "places_submit"
  | "traffic_report"
  | "consultations_open"
  | "places_report"
  | "routes_submit"
> = {
  "places.submit": "places_submit",
  "traffic.report": "traffic_report",
  "consultations.open": "consultations_open",
  "places.report": "places_report",
  "routes.submit": "routes_submit",
};

/** What the downloaded copy covers, and what it does not. */
const FEATURES = [
  { key: "featurePlaces", icon: "checkCircle" },
  { key: "featureMap", icon: "map" },
  { key: "featureContributions", icon: "send" },
] as const;

const BLOCKED_REASONS = [
  "stale_report",
  "duplicate",
  "municipality_mismatch",
  "outside_province",
  "invalid_street",
] as const;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("es-DO", { dateStyle: "medium" }).format(date);
}

export default function OfflineScreen() {
  const t = useTranslations("offline");
  const { colors } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const format = useFormatter();
  const toast = useToast();
  const offline = useOfflineStatus();
  const outbox = useOutbox();

  const [checkingNetwork, setCheckingNetwork] = useState(false);
  const [localError, setLocalError] = useState<"offline" | null>(null);

  const runDownload = async () => {
    setLocalError(null);
    try {
      await offline.download();
      toast.show({ title: t("downloadedToast") });
    } catch {
      // expected: the error is captured in `offline.error` and rendered inline.
    }
  };

  const handleRequestDownload = async () => {
    setLocalError(null);
    setCheckingNetwork(true);
    try {
      const net = await Network.getNetworkStateAsync();
      const connected =
        net.isConnected !== false && net.isInternetReachable !== false;
      if (!connected || net.type === Network.NetworkStateType.NONE) {
        setLocalError("offline");
        return;
      }

      const isUnmetered =
        net.type === Network.NetworkStateType.WIFI ||
        net.type === Network.NetworkStateType.ETHERNET;

      if (!isUnmetered) {
        const manifest = await api.offline.manifest().catch(() => null);
        const estimatedBytes =
          manifest?.snapshotBytes ?? offline.snapshot?.sizeBytes ?? 3_100_000;
        Alert.alert(
          t("meteredTitle"),
          t("meteredBody", { size: formatBytes(estimatedBytes) }),
          [
            { text: t("meteredCancel"), style: "cancel" },
            { text: t("meteredConfirm"), onPress: () => void runDownload() },
          ],
        );
        return;
      }
    } finally {
      setCheckingNetwork(false);
    }

    await runDownload();
  };

  const handleRemove = async () => {
    setLocalError(null);
    await offline.remove();
    toast.show({ title: t("removedToast"), tone: "info" });
  };

  const handleFlushOutbox = async () => {
    const result = await outbox.flush();
    if (result.sent > 0) {
      toast.show({ title: t("outboxSentToast", { count: result.sent }) });
    }
  };

  const activeError = localError ?? offline.error;
  const percent = Math.round((offline.progress?.fraction ?? 0) * 100);

  return (
    <>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.page }}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: ACTION_BAR_SPACE + bottom },
        ]}
      >
        <Stack.Screen options={{ title: t("title") }} />

        <Card
          style={[styles.heroCard, { backgroundColor: colors.card }]}
          testID="offline-status-card"
        >
          <View style={styles.badgeRow}>
            <Badge
              tone={offline.ready ? "success" : "neutral"}
              icon={offline.ready ? "checkCircle" : "cloudDownload"}
              label={offline.ready ? t("readyBadge") : t("notDownloadedBadge")}
            />
            <Badge
              tone={
                offline.isOffline
                  ? "warning"
                  : offline.isMetered
                    ? "neutral"
                    : "accent"
              }
              icon={
                offline.isOffline
                  ? "wifiOff"
                  : offline.isMetered
                    ? "smartphone"
                    : "wifi"
              }
              label={
                offline.isOffline
                  ? t("offlineBadge")
                  : offline.isMetered
                    ? t("onlineCellular")
                    : t("onlineWifi")
              }
            />
          </View>

          <View>
            <Text variant="title">{t("snapshotTitle")}</Text>
            <Text tone="secondary">{t("provinceTitle")}</Text>
          </View>
          {offline.snapshot && !offline.downloading ? (
            <View accessible>
              <Text variant="figure">
                {format.number(offline.snapshot.placeCount)}
              </Text>
              <Text variant="callout" tone="secondary">
                {t("placesRowTitle")}
              </Text>
            </View>
          ) : null}
          <Text>{t("cardLede")}</Text>
          <View style={styles.features}>
            {FEATURES.map((feature) => (
              <View key={feature.key} style={styles.feature}>
                <View
                  style={[
                    styles.featureTile,
                    { backgroundColor: colors.paper3 },
                  ]}
                >
                  <Icon name={feature.icon} size={20} color="text" />
                </View>
                <View style={styles.featureText}>
                  <Text variant="bodyStrong">{t(feature.key)}</Text>
                  <Text variant="callout" tone="secondary">
                    {t(`${feature.key}Note`)}
                  </Text>
                </View>
              </View>
            ))}
          </View>

          {offline.downloading && offline.progress ? (
            <View style={styles.progressBox} testID="offline-progress">
              <Text variant="figure">
                {format.number(percent / 100, { style: "percent" })}
              </Text>
              <View style={styles.progressHeader}>
                <Text variant="subhead" weight="600">
                  {t(`progressStage.${offline.progress.stage}`, { percent })}
                </Text>
              </View>
              <View
                style={[styles.progressTrack, { backgroundColor: colors.fill }]}
              >
                <View
                  style={[
                    styles.progressFill,
                    {
                      backgroundColor: colors.accent,
                      width: `${Math.max(4, Math.min(100, percent))}%`,
                    },
                  ]}
                />
              </View>
            </View>
          ) : null}
        </Card>

        {activeError ? (
          <Card
            style={[
              styles.noticeCard,
              {
                backgroundColor: colors.card,
                borderColor: colors.hairline,
              },
            ]}
            testID="offline-error-card"
          >
            <View style={styles.noticeHeader}>
              <Icon name="alertCircle" size={20} color="dangerInk" />
              <Text
                variant="subhead"
                weight="600"
                style={{ color: colors.dangerInk, flex: 1 }}
              >
                {t(`errors.${activeError}`)}
              </Text>
            </View>
            {offline.snapshot ? (
              <Text variant="footnote" style={{ color: colors.dangerInk }}>
                {t("keptPreviousNote", {
                  date: formatDate(offline.snapshot.generatedAt),
                })}
              </Text>
            ) : null}
          </Card>
        ) : null}

        {offline.loading ? (
          <Skeleton height={160} rounded={radius.card} />
        ) : offline.snapshot ? (
          <>
            <ListSection title={t("snapshotSection")}>
              <ListRow
                title={t("versionDate")}
                chip={{ label: formatDate(offline.snapshot.generatedAt) }}
                icon="clock"
                testID="offline-version-date"
              />
              <ListRow
                title={t("sizeLabel")}
                chip={{ label: formatBytes(offline.snapshot.sizeBytes) }}
                icon="hardDrive"
                testID="offline-version-size"
              />
              <ListRow
                title={t("routesRowTitle")}
                chip={{ label: format.number(offline.snapshot.routeCount) }}
                icon="trail"
              />
              <ListRow
                title={t("roadsRowTitle")}
                chip={{ label: format.number(offline.snapshot.roadCount) }}
                icon="route"
              />
            </ListSection>

            <ListSection footer={t("removeHint")}>
              <ListRow
                title={t("removeAction")}
                icon="trash"
                destructive
                onPress={() => void handleRemove()}
                testID="offline-remove"
              />
            </ListSection>
          </>
        ) : null}

        <ListSection title={t("outboxSection")}>
          {outbox.items.length === 0 ? (
            <ListRow title={t("outboxEmpty")} icon="send" />
          ) : (
            outbox.items.map((item) => (
              <OutboxRowItem
                key={item.requestId}
                item={item}
                onRetry={() => void outbox.retry(item.requestId)}
                onRemove={async () => {
                  await outbox.remove(item.requestId);
                  toast.show({ title: t("outboxRemovedToast"), tone: "info" });
                }}
              />
            ))
          )}
        </ListSection>

        {outbox.pendingCount > 0 ? (
          <Button
            label={
              outbox.flushing ? t("outboxFlushing") : t("outboxFlushAction")
            }
            icon="send"
            variant="secondary"
            loading={outbox.flushing}
            disabled={outbox.flushing || offline.isOffline}
            onPress={() => void handleFlushOutbox()}
            testID="offline-outbox-flush"
            block
          />
        ) : null}
      </ScrollView>
      <ActionBar>
        <PillButton
          label={
            offline.downloading
              ? t("downloadingAction")
              : offline.ready
                ? t("updateAction")
                : t("downloadAction")
          }
          icon={offline.ready ? "refresh" : "cloudDownload"}
          loading={offline.downloading || checkingNetwork}
          disabled={offline.downloading || checkingNetwork}
          onPress={() => void handleRequestDownload()}
          testID="offline-download-button"
        />
      </ActionBar>
    </>
  );
}

function OutboxRowItem({
  item,
  onRetry,
  onRemove,
}: {
  item: OutboxItem;
  onRetry: () => void;
  onRemove: () => void;
}) {
  const t = useTranslations("offline");
  const procedureLabel = t(`outboxProcedure.${PROCEDURE_KEY[item.procedure]}`);

  const reason = item.blocked
    ? (BLOCKED_REASONS.find((reason) => reason === item.errorReason) ??
      "generic")
    : item.errorReason === "unauthenticated"
      ? item.errorReason
      : null;

  return (
    <View style={styles.outboxItem} testID={`outbox-item-${item.requestId}`}>
      <View style={styles.outboxHeader}>
        <View style={styles.outboxText}>
          <Text variant="heading" numberOfLines={1}>
            {item.title}
          </Text>
          <Text variant="footnote" tone="tertiary">
            {procedureLabel}
          </Text>
        </View>
        <Badge
          tone={item.blocked ? "danger" : "warning"}
          icon={item.blocked ? "alertCircle" : "clock"}
          label={
            item.blocked ? t("outboxStatusBlocked") : t("outboxStatusWaiting")
          }
        />
      </View>

      {reason ? (
        <Text variant="footnote" tone="danger">
          {t(`outboxErrors.${reason}`)}
        </Text>
      ) : null}

      <View style={styles.outboxActions}>
        {item.errorReason !== "stale_report" ? (
          <Button
            label={t("outboxRetryAction")}
            icon="refresh"
            variant="secondary"
            size="sm"
            onPress={onRetry}
            testID={`outbox-retry-${item.requestId}`}
          />
        ) : null}
        <Button
          label={t("outboxRemoveAction")}
          icon="trash"
          variant="destructive"
          size="sm"
          onPress={onRemove}
          testID={`outbox-remove-${item.requestId}`}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    width: "100%",
    maxWidth: metrics.readable,
    alignSelf: "center",
    padding: space.gutter,
    gap: space.lg,
  },
  heroCard: {
    gap: space.md,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
  },
  features: { gap: space.md },
  feature: { flexDirection: "row", alignItems: "center", gap: space.md },
  featureTile: {
    width: 40,
    height: 40,
    borderRadius: radius.field,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  featureText: { flex: 1, gap: 2 },
  progressBox: {
    gap: space.xs + 2,
  },
  progressHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: space.sm,
  },
  progressTrack: {
    height: 8,
    borderRadius: radius.pill,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: radius.pill,
  },
  noticeCard: {
    gap: space.sm + 2,
  },
  noticeHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  outboxItem: {
    padding: space.md,
    gap: space.sm,
  },
  outboxHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: space.sm,
  },
  outboxText: {
    flex: 1,
    gap: 2,
  },
  outboxActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
    marginTop: space.xxs,
  },
});

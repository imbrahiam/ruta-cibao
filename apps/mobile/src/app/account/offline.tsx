import * as Network from "expo-network";
import { Stack } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import {
  type OutboxItem,
  type OutboxProcedure,
  useOutbox,
} from "@/features/offline/outbox";
import { useOfflineStatus } from "@/features/offline/store";
import { api } from "@/lib/api";
import {
  ACTION_BAR_SPACE,
  ActionBar,
  PillButton,
  useActionBarRest,
} from "@/ui/button";
import { GlyphDisc } from "@/ui/category-badge";
import { askChoice } from "@/ui/confirm";
import { Figure } from "@/ui/figure";
import {
  ACTIVITY_LEAD,
  ActivityRow,
  GroupHeader,
  ROW_GAP,
  Row,
  RowGroup,
} from "@/ui/list";
import { haptic } from "@/ui/pressable";
import { ProgressBar } from "@/ui/progress-bar";
import { Notice, Reveal, Skeleton } from "@/ui/states";
import { Card } from "@/ui/surfaces";
import { Badge, StatusTag } from "@/ui/tags";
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
  // The province's day, as everywhere else in the app (i18n/provider.tsx).
  return new Intl.DateTimeFormat("es-DO", {
    dateStyle: "medium",
    timeZone: "America/Santo_Domingo",
  }).format(date);
}

export default function OfflineScreen() {
  const t = useTranslations("offline");
  const { colors } = useTheme();
  const rest = useActionBarRest();
  const tc = useTranslations("common");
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
      void haptic("success");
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

  const [removing, setRemoving] = useState(false);
  const handleRemove = async () => {
    setLocalError(null);
    setRemoving(true);
    try {
      await offline.remove();
      toast.show({ title: t("removedToast"), tone: "info" });
    } finally {
      setRemoving(false);
    }
  };
  const confirmRemove = () =>
    askChoice({
      title: t("removeAction"),
      message: t("removeHint"),
      choices: [
        {
          label: t("removeAction"),
          style: "destructive",
          onPress: () => void handleRemove(),
        },
        { label: tc("cancel"), style: "cancel" },
      ],
    });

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
          { paddingBottom: ACTION_BAR_SPACE + rest },
        ]}
      >
        <Stack.Screen options={{ title: t("title") }} />

        <Card style={styles.heroCard} testID="offline-status-card">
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
            <Figure
              id="offline-places"
              value={offline.snapshot.placeCount}
              unit={t("placesRowTitle")}
            />
          ) : null}

          {offline.downloading && offline.progress ? (
            <View
              style={styles.progressBox}
              testID="offline-progress"
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={t(`progressStage.${offline.progress.stage}`, {
                percent,
              })}
              accessibilityValue={{ min: 0, max: 100, now: percent }}
            >
              <Figure id="offline-progress" value={percent} unit="%" />
              <Text variant="callout" weight="600">
                {t(`progressStage.${offline.progress.stage}`, { percent })}
              </Text>
              <ProgressBar value={Math.max(4, percent) / 100} />
            </View>
          ) : null}
        </Card>

        {activeError ? (
          <Notice
            icon={activeError === "offline" ? "wifiOff" : "alertCircle"}
            tone={activeError === "offline" ? "offline" : "danger"}
            title={t(`errors.${activeError}`)}
            body={
              offline.snapshot
                ? t("keptPreviousNote", {
                    date: formatDate(offline.snapshot.generatedAt),
                  })
                : undefined
            }
            action={{
              label: tc("retry"),
              icon: "rotate",
              onPress: () => void handleRequestDownload(),
            }}
            live="assertive"
            testID="offline-error-card"
          />
        ) : null}

        <View>
          <GroupHeader title={t("featuresTitle")} first />
          <RowGroup>
            {FEATURES.map((feature) => (
              <Row
                key={feature.key}
                icon={feature.icon}
                title={t(feature.key)}
                subtitle={t(`${feature.key}Note`)}
                subtitleLines={4}
              />
            ))}
          </RowGroup>
        </View>

        {offline.loading ? (
          <View style={styles.skeletons}>
            <Skeleton height={176} rounded={radius.card} />
            <Skeleton height={64} rounded={radius.card} />
          </View>
        ) : offline.snapshot ? (
          <Reveal style={styles.skeletons}>
            <View>
              <GroupHeader title={t("snapshotSection")} first />
              <RowGroup>
                <Row
                  title={t("versionDate")}
                  chip={{ label: formatDate(offline.snapshot.generatedAt) }}
                  icon="clock"
                  testID="offline-version-date"
                />
                <Row
                  title={t("sizeLabel")}
                  chip={{ label: formatBytes(offline.snapshot.sizeBytes) }}
                  icon="hardDrive"
                  testID="offline-version-size"
                />
                <Row
                  title={t("routesRowTitle")}
                  chip={{ label: format.number(offline.snapshot.routeCount) }}
                  icon="trail"
                />
                <Row
                  title={t("roadsRowTitle")}
                  chip={{ label: format.number(offline.snapshot.roadCount) }}
                  icon="route"
                />
              </RowGroup>
            </View>

            <View style={styles.removeBlock}>
              <RowGroup>
                <Row
                  title={t("removeAction")}
                  icon="trash"
                  destructive
                  accessory={removing ? <ActivityIndicator /> : undefined}
                  onPress={removing ? undefined : confirmRemove}
                  testID="offline-remove"
                />
              </RowGroup>
              <Text variant="callout" tone="secondary">
                {t("removeHint")}
              </Text>
            </View>
          </Reveal>
        ) : null}

        {/* Nothing waiting, nothing to say: "Tus aportes" above already
            tells how they are sent. */}
        {outbox.items.length > 0 ? (
          <View>
            <GroupHeader title={t("outboxSection")} first />
            <RowGroup>
              {outbox.items.map((item) => (
                <OutboxRowItem
                  key={item.requestId}
                  item={item}
                  onRetry={() => void outbox.retry(item.requestId)}
                  onRemove={() =>
                    askChoice({
                      title: t("outboxRemoveAction"),
                      choices: [
                        {
                          label: t("outboxRemoveAction"),
                          style: "destructive",
                          onPress: () =>
                            void (async () => {
                              await outbox.remove(item.requestId);
                              toast.show({
                                title: t("outboxRemovedToast"),
                                tone: "info",
                              });
                            })(),
                        },
                        { label: tc("cancel"), style: "cancel" },
                      ],
                    })
                  }
                />
              ))}
            </RowGroup>
          </View>
        ) : null}

        {outbox.pendingCount > 0 ? (
          <PillButton
            label={
              outbox.flushing ? t("outboxFlushing") : t("outboxFlushAction")
            }
            icon="send"
            kind="tonal"
            loading={outbox.flushing}
            disabled={outbox.flushing || offline.isOffline}
            accessibilityHint={
              offline.isOffline ? t("offlineBadge") : undefined
            }
            onPress={() => void handleFlushOutbox()}
            testID="offline-outbox-flush"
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
      <ActivityRow
        title={item.title}
        meta={procedureLabel}
        leading={
          <GlyphDisc
            icon={item.blocked ? "alertCircle" : "send"}
            size={ACTIVITY_LEAD}
          />
        }
        trailing={
          <StatusTag
            tone={item.blocked ? "danger" : "warning"}
            icon={item.blocked ? "alertCircle" : "clock"}
            label={
              item.blocked ? t("outboxStatusBlocked") : t("outboxStatusWaiting")
            }
          />
        }
        noteWarning
        note={
          reason ? (
            <Text variant="callout">{t(`outboxErrors.${reason}`)}</Text>
          ) : undefined
        }
      />
      <View style={styles.outboxActions}>
        {item.errorReason !== "stale_report" ? (
          <PillButton
            label={t("outboxRetryAction")}
            icon="refresh"
            kind="tonal"
            compact
            fill={false}
            onPress={onRetry}
            testID={`outbox-retry-${item.requestId}`}
          />
        ) : null}
        <PillButton
          label={t("outboxRemoveAction")}
          icon="trash"
          kind="danger"
          compact
          fill={false}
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
  progressBox: { gap: space.sm },
  skeletons: { gap: space.lg },
  removeBlock: { gap: space.sm },
  outboxItem: { paddingBottom: space.md },
  /** In line with the row's text, past its 48 pt leading. */
  outboxActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
    marginLeft: space.md + ACTIVITY_LEAD + ROW_GAP,
    paddingRight: space.md,
  },
});

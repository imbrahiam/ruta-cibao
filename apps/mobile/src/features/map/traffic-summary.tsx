import { ORPCError } from "@orpc/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useRef } from "react";
import { StyleSheet, View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { useMemberAction } from "@/features/auth/session";
import { ContentMenu } from "@/features/safety/content-menu";
import { useAgo } from "@/i18n/ago";
import { orpc } from "@/lib/api";
import { PillButton } from "@/ui/button";
import { GlyphDisc } from "@/ui/category-badge";
import { Facts } from "@/ui/facts";
import { haptic } from "@/ui/pressable";
import { Card, IconButton, NavButton } from "@/ui/surfaces";
import { Badge } from "@/ui/tags";
import { Text } from "@/ui/text";
import { radius, space, useLargeText, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";
import type { TrafficReport } from "./data";
import { TrafficBadge, trafficSignKind } from "./traffic-signs";
import { useShareTarget } from "./use-share-target";

type Verdict = NonNullable<TrafficReport["myVerdict"]>;

function vote(report: TrafficReport, verdict: Verdict): TrafficReport {
  if (report.myVerdict === verdict) return report;
  return {
    ...report,
    myVerdict: verdict,
    stillCount: Math.max(
      0,
      report.stillCount +
        Number(verdict === "still") -
        Number(report.myVerdict === "still"),
    ),
    clearedCount: Math.max(
      0,
      report.clearedCount +
        Number(verdict === "cleared") -
        Number(report.myVerdict === "cleared"),
    ),
  };
}

/**
 * The fixed top of a road notice's map sheet: what and where, how fresh, how
 * serious, and the two answers that keep it current (its actions).
 */
export function TrafficSheetHeader({
  report,
  onClose,
  onConfirmed,
}: {
  report: TrafficReport;
  onClose: () => void;
  onConfirmed: (report: TrafficReport) => void;
}) {
  const t = useTranslations();
  const tc = useTranslations("common");
  const format = useFormatter();
  const { colors } = useTheme();
  const large = useLargeText();
  const ago = useAgo();
  const toast = useToast();
  const shareTarget = useShareTarget();
  const client = useQueryClient();
  const asMember = useMemberAction();
  const submitting = useRef(false);
  const confirm = useMutation(
    orpc.traffic.confirm.mutationOptions({
      onSuccess: (result, { verdict }) => {
        const patch = {
          state: result.status,
          myVerdict: verdict,
          stillCount: result.stillCount,
          clearedCount: result.clearedCount,
          expiresAt: result.expiresAt,
        };
        client.setQueriesData<TrafficReport[]>(
          { queryKey: orpc.traffic.active.key() },
          (items) =>
            items?.map((item) =>
              item.id === report.id ? { ...item, ...patch } : item,
            ),
        );
        client.setQueryData<TrafficReport>(
          orpc.traffic.detail.queryKey({ input: { id: report.id } }),
          (item) => (item ? { ...item, ...patch } : item),
        );
        onConfirmed({ ...report, ...patch });
        // The toast carries its own haptic.
        if (result.status === "cleared")
          toast.show({ title: t("traffic.thanksCleared") });
        else void haptic("success");
      },
      onError: (error) => {
        if (error instanceof ORPCError && error.code === "UNAUTHORIZED") {
          router.push("/sign-in");
          return;
        }
        toast.show({
          title: t("common.errorTitle"),
          body: t("common.errorBody"),
          tone: "error",
        });
      },
      onSettled: () => {
        submitting.current = false;
        void client.invalidateQueries({ queryKey: orpc.traffic.active.key() });
      },
    }),
  );
  const shown =
    confirm.isPending && confirm.variables?.verdict
      ? vote(report, confirm.variables.verdict)
      : report;
  const blocking = report.severity === "blocking";
  const answers = [
    {
      verdict: "still",
      label: t(blocking ? "traffic.stillBlocked" : "traffic.still"),
      count: shown.stillCount,
      icon: "thumbsUp",
    },
    {
      verdict: "cleared",
      label: t(blocking ? "traffic.goneBlocked" : "traffic.gone"),
      count: shown.clearedCount,
      icon: "thumbsDown",
    },
  ] as const;

  const tools = (
    <>
      <IconButton
        {...shareTarget(report.categoryName, {
          kind: "traffic",
          ref: report.id,
        })}
      />
      {report.isMine ? null : (
        <ContentMenu
          target={{ kind: "traffic", ref: report.id }}
          onHidden={onClose}
        />
      )}
    </>
  );

  return (
    <View style={styles.wrap}>
      <View style={styles.top}>
        <TrafficBadge
          kind={trafficSignKind(report.categoryName, report.categoryIcon)}
          size={44}
        />
        <View style={styles.title}>
          <Text variant="sheetTitle" accessibilityRole="header">
            {report.categoryName}
          </Text>
          <Facts
            tone="secondary"
            facts={[
              {
                icon: "user",
                text: report.reportedBy
                  ? t("traffic.reportedBy", { name: report.reportedBy })
                  : t("traffic.reportedAnon"),
              },
              report.reporterResidentVerified && {
                icon: "shieldCheck",
                text: t("traffic.resident"),
              },
            ]}
          />
        </View>
        {large ? null : tools}
        <NavButton icon="close" label={tc("close")} onPress={onClose} />
      </View>
      {large ? <View style={styles.tools}>{tools}</View> : null}
      <View style={styles.actions}>
        <Badge label={report.municipalityName} icon="building" />
        <Badge label={ago(report.createdAt)} icon="clock" />
        <Badge
          label={t(`traffic.severity.${report.severity ?? "minor"}`)}
          tone={blocking ? "danger" : "warning"}
        />
      </View>
      <View style={styles.actions}>
        <Badge
          icon="clock"
          label={t("traffic.expires", {
            time: format.dateTime(new Date(report.expiresAt), "time"),
          })}
        />
      </View>
      {report.isMine ? null : (
        <View style={styles.actions}>
          {answers.map(({ verdict, label, count, icon }) => {
            const chosen = shown.myVerdict === verdict;
            return (
              <View
                key={verdict}
                style={[
                  styles.answer,
                  chosen && { borderColor: colors.accentInk },
                ]}
              >
                <PillButton
                  label={
                    count > 0 ? `${label}  ${format.number(count)}` : label
                  }
                  icon={chosen ? "checkCircle" : icon}
                  kind="quiet"
                  disabled={confirm.isPending || chosen}
                  haptic="none"
                  onPress={() =>
                    asMember(() => {
                      if (
                        submitting.current ||
                        report.myVerdict === verdict ||
                        report.isMine
                      )
                        return;
                      submitting.current = true;
                      confirm.mutate({ reportId: report.id, verdict });
                    })
                  }
                />
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

/** The rest of a road notice: its words, the answers so far, yours, and its length. */
export function TrafficSummary({ report }: { report: TrafficReport }) {
  const t = useTranslations();
  const blocking = report.severity === "blocking";
  const description = report.description?.trim();

  return (
    <View style={styles.wrap} testID="traffic-summary">
      {description &&
      (report.isMine || report.descriptionModerationStatus === "published") ? (
        <Text>{description}</Text>
      ) : null}
      {report.isMine &&
      description &&
      report.descriptionModerationStatus !== "published" ? (
        <Text variant="callout" tone="secondary">
          {t(`safety.publication.${report.descriptionModerationStatus}Text`)}
        </Text>
      ) : null}
      {report.isMine ? (
        <Facts
          facts={[
            report.stillCount > 0 && {
              icon: "thumbsUp",
              text: t(
                blocking ? "traffic.stillBlockedVoices" : "traffic.stillVoices",
                { count: report.stillCount },
              ),
            },
            report.clearedCount > 0 && {
              icon: "thumbsDown",
              text: t(
                blocking
                  ? "traffic.goneBlockedVoices"
                  : "traffic.clearedVoices",
                { count: report.clearedCount },
              ),
            },
          ]}
        />
      ) : null}
      {report.myVerdict ? (
        <Card>
          <Facts
            tone="accent"
            facts={[
              {
                icon: "checkCircle",
                text: t(
                  report.myVerdict === "still"
                    ? "traffic.thanksStill"
                    : "traffic.thanksCleared",
                ),
              },
            ]}
          />
        </Card>
      ) : null}
      {report.lengthMeters ? (
        <Card style={styles.measure}>
          <GlyphDisc icon="ruler" tint="brand" />
          <View style={styles.measureCopy}>
            <Text variant="figureSm" numberOfLines={1}>
              {t("directions.distanceMeters", {
                distance: report.lengthMeters,
              })}
            </Text>
            <Text variant="callout" tone="secondary">
              {t("traffic.segment")}
            </Text>
          </View>
        </Card>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.sm,
  },
  answer: {
    flexGrow: 1,
    flexBasis: 140,
    borderWidth: 2,
    borderColor: "transparent",
    borderRadius: radius.pill,
  },
  top: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  title: { flex: 1, gap: space.xs },
  measure: { flexDirection: "row", alignItems: "center", gap: space.md },
  measureCopy: { flex: 1 },
  tools: { flexDirection: "row", justifyContent: "flex-end", gap: space.sm },
});

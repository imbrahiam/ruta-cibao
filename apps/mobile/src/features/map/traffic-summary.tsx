import { ORPCError } from "@orpc/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useRef } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { useMemberAction } from "@/features/auth/session";
import { describeProblem } from "@/features/offline/transport";
import { ContentMenu } from "@/features/safety/content-menu";
import { useAgo } from "@/i18n/ago";
import { orpc } from "@/lib/api";
import { PillButton } from "@/ui/button";
import { GlyphDisc } from "@/ui/category-badge";
import { Facts, timeFact, townFact } from "@/ui/facts";
import { Figure } from "@/ui/figure";
import { haptic } from "@/ui/pressable";
import { SheetHeader } from "@/ui/sheet-header";
import { Notice } from "@/ui/states";
import { Card, IconButton } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { space, useLargeText } from "@/ui/theme";
import { useToast } from "@/ui/toast";
import type { TrafficReport } from "./data";
import { TrafficBadge, TrafficSign, trafficSignKind } from "./traffic-signs";
import { useShareTarget } from "./use-share-target";

type Verdict = NonNullable<TrafficReport["myVerdict"]>;

/** Below this width the two answers take a row each, so neither is cut. */
const ANSWERS_SIDE_BY_SIDE = 390;
/** The report's own sign on its answer: the bare art (no wash disc), a little larger than a glyph so it reads. */
const ANSWER_GLYPH = 22;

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
 * The fixed top of a road notice's map sheet: the sign and what it is, who
 * reported it, where, how fresh and until when, and the two answers that keep
 * it current (its actions).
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
  const large = useLargeText();
  const { width } = useWindowDimensions();
  // Side by side they share the width equally; narrow or large, a row each.
  const stacked = large || width < ANSWERS_SIDE_BY_SIDE;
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
        void describeProblem(error).then(({ title, body }) =>
          toast.show({ title: tc(title), body: tc(body), tone: "error" }),
        );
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
  const sign = trafficSignKind(report.categoryName, report.categoryIcon);
  const answers = [
    {
      verdict: "still",
      label: t(blocking ? "traffic.stillBlocked" : "traffic.still"),
      count: shown.stillCount,
    },
    {
      verdict: "cleared",
      label: t(blocking ? "traffic.goneBlocked" : "traffic.gone"),
      count: shown.clearedCount,
    },
  ] as const;
  const reporter = report.reportedBy
    ? t("traffic.reportedBy", { name: report.reportedBy })
    : t("traffic.reportedAnon");

  const tools = (
    <>
      <IconButton
        {...shareTarget(report.categoryName, {
          kind: "traffic",
          ref: report.id,
        })}
        variant="glass"
      />
      {report.isMine ? null : (
        <ContentMenu
          target={{ kind: "traffic", ref: report.id }}
          onHidden={onClose}
          variant="glass"
        />
      )}
    </>
  );

  return (
    <View style={styles.wrap}>
      <SheetHeader
        title={report.categoryName}
        onClose={onClose}
        leading={<TrafficBadge kind={sign} size={44} />}
        trailing={tools}
      />
      <View style={styles.meta}>
        <Facts
          tone="secondary"
          facts={[
            { icon: "user", text: reporter },
            report.reporterResidentVerified && {
              icon: "shieldCheck",
              text: t("traffic.resident"),
            },
          ]}
        />
        <Facts
          tone="secondary"
          facts={[
            townFact(report.municipalityName),
            timeFact(ago(report.createdAt)),
            {
              icon: "timer",
              text: t("traffic.expires", {
                time: format.dateTime(new Date(report.expiresAt), "time"),
              }),
            },
          ]}
        />
      </View>
      {report.isMine ? null : (
        <View style={[styles.answers, stacked && styles.stacked]}>
          {answers.map(({ verdict, label, count }) => {
            const chosen = shown.myVerdict === verdict;
            return (
              <View key={verdict} style={stacked ? null : styles.answerSlot}>
                <PillButton
                  kind="quiet"
                  label={label}
                  count={count > 0 ? count : undefined}
                  countId={`${report.id}-${verdict}`}
                  selected={chosen}
                  // A vote on its way shows on its own pill; the chosen
                  // answer is not pressed again.
                  loading={
                    confirm.isPending && confirm.variables?.verdict === verdict
                  }
                  disabled={confirm.isPending || chosen}
                  leading={
                    verdict === "still" ? (
                      <TrafficSign kind={sign} size={ANSWER_GLYPH} />
                    ) : undefined
                  }
                  accessibilityHint={
                    chosen ? t("traffic.yourAnswer") : undefined
                  }
                  icon={verdict === "cleared" ? "checkCircle" : undefined}
                  testID={`traffic-answer-${verdict}`}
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
  const format = useFormatter();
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
        <Notice
          icon={
            report.descriptionModerationStatus === "hidden" ? "eyeOff" : "clock"
          }
          tone={
            report.descriptionModerationStatus === "hidden"
              ? "warning"
              : "neutral"
          }
          body={t(
            `safety.publication.${report.descriptionModerationStatus}Text`,
          )}
          fill="paper3"
        />
      ) : null}
      {report.isMine ? (
        <Facts
          facts={[
            report.stillCount > 0 && {
              icon: "users",
              text: t(
                blocking ? "traffic.stillBlockedVoices" : "traffic.stillVoices",
                { count: report.stillCount },
              ),
            },
            report.clearedCount > 0 && {
              icon: "checkCircle",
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
        <Notice
          icon="checkCircle"
          body={t(
            report.myVerdict === "still"
              ? "traffic.thanksStill"
              : "traffic.thanksCleared",
          )}
          fill="paper3"
          live="polite"
        />
      ) : null}
      {report.lengthMeters ? (
        <Card style={styles.measure} fill="paper3">
          <GlyphDisc icon="distance" />
          <View style={styles.measureCopy}>
            <Figure
              value={report.lengthMeters}
              unit={t("traffic.metersUnit")}
              size="inline"
              style={styles.measureFigure}
              id={`traffic-length-${report.id}`}
              accessibilityLabel={t("directions.distanceMeters", {
                distance: format.number(report.lengthMeters),
              })}
            />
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
  meta: { gap: space.xxs },
  answers: { flexDirection: "row", gap: space.sm },
  stacked: { flexDirection: "column" },
  answerSlot: { flex: 1, flexBasis: 0 },
  measure: { flexDirection: "row", alignItems: "center", gap: space.md },
  measureCopy: { flex: 1 },
  // An inline figure centres itself across a row; in this column it shares
  // the label's left edge.
  measureFigure: { alignSelf: "flex-start" },
});

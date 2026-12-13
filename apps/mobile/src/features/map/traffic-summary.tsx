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
import { GlyphDisc } from "@/ui/category-badge";
import { Facts } from "@/ui/facts";
import { Figure } from "@/ui/figure";
import { Icon } from "@/ui/icon";
import { haptic, PressableScale } from "@/ui/pressable";
import { Card, IconButton, NavButton } from "@/ui/surfaces";
import { Badge } from "@/ui/tags";
import { Text } from "@/ui/text";
import { radius, space, type, useLargeText, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";
import type { TrafficReport } from "./data";
import { TrafficBadge, trafficSignKind } from "./traffic-signs";
import { useShareTarget } from "./use-share-target";

type Verdict = NonNullable<TrafficReport["myVerdict"]>;

/** Below this width the two answers take a row each, so neither is cut. */
const ANSWERS_SIDE_BY_SIDE = 390;
/** The answers' glyphs: the report's own sign, or the check. */
const ANSWER_GLYPH = 18;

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
  const { colors } = useTheme();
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
      <View style={styles.top}>
        <TrafficBadge kind={sign} size={44} />
        <Text
          variant="sheetTitle"
          accessibilityRole="header"
          style={styles.title}
        >
          {report.categoryName}
        </Text>
        {large ? null : tools}
        <NavButton icon="close" label={tc("close")} onPress={onClose} />
      </View>
      {large ? <View style={styles.tools}>{tools}</View> : null}
      <View
        style={styles.byline}
        accessible
        accessibilityLabel={
          report.reporterResidentVerified
            ? `${reporter}, ${t("traffic.resident")}`
            : reporter
        }
      >
        <View style={styles.fact}>
          <Icon name="user" size={16} color="textTertiary" />
          <Text
            variant="callout"
            tone="secondary"
            numberOfLines={2}
            style={styles.shrink}
          >
            {reporter}
          </Text>
        </View>
        {report.reporterResidentVerified ? (
          <View style={styles.fact}>
            <Icon name="shieldCheck" size={16} color="textTertiary" />
            <Text variant="callout" tone="secondary" numberOfLines={1}>
              {t("traffic.resident")}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={styles.chips}>
        <Badge label={report.municipalityName} icon="building" />
        <Badge label={ago(report.createdAt)} icon="clock" />
        <Badge
          icon="clock"
          label={t("traffic.expires", {
            time: format.dateTime(new Date(report.expiresAt), "time"),
          })}
        />
      </View>
      {report.isMine ? null : (
        <View style={[styles.answers, stacked && styles.stacked]}>
          {answers.map(({ verdict, label, count }) => {
            const chosen = shown.myVerdict === verdict;
            const inactive = confirm.isPending || chosen;
            const text =
              count > 0 ? `${label}  ${format.number(count)}` : label;
            return (
              <PressableScale
                key={verdict}
                haptic="none"
                disabled={inactive}
                accessibilityRole="button"
                accessibilityLabel={text}
                accessibilityState={{ disabled: inactive, selected: chosen }}
                containerStyle={stacked ? null : styles.answerSlot}
                style={[
                  styles.answer,
                  { backgroundColor: colors.paper3 },
                  chosen && { borderColor: colors.accentInk },
                  confirm.isPending && !chosen && styles.waiting,
                ]}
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
              >
                {verdict === "still" ? (
                  <TrafficBadge kind={sign} size={ANSWER_GLYPH} />
                ) : (
                  <Icon
                    name="checkCircle"
                    size={ANSWER_GLYPH}
                    color={chosen ? "accentInk" : "text"}
                    weight="semibold"
                    filled={chosen}
                  />
                )}
                <Text
                  numberOfLines={2}
                  style={[
                    type.callout,
                    styles.answerLabel,
                    { color: colors.text },
                  ]}
                >
                  {text}
                </Text>
              </PressableScale>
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
        <Text variant="callout" tone="secondary">
          {t(`safety.publication.${report.descriptionModerationStatus}Text`)}
        </Text>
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
          <GlyphDisc icon="distance" tint="brand" />
          <View style={styles.measureCopy}>
            <Figure
              value={report.lengthMeters}
              unit={t("traffic.metersUnit")}
              size="inline"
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
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.sm,
  },
  byline: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 14,
    rowGap: space.xxs,
    marginTop: -space.xs,
  },
  fact: { flexDirection: "row", alignItems: "center", gap: space.xs },
  shrink: { flexShrink: 1 },
  answers: { flexDirection: "row", gap: space.sm },
  stacked: { flexDirection: "column" },
  answerSlot: { flex: 1, flexBasis: 0 },
  answer: {
    flexGrow: 1,
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderWidth: 2,
    borderColor: "transparent",
    borderRadius: radius.pill,
    borderCurve: "continuous",
  },
  answerLabel: { flexShrink: 1, fontWeight: "600", textAlign: "center" },
  waiting: { opacity: 0.4 },
  top: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  title: { flex: 1, alignSelf: "center" },
  measure: { flexDirection: "row", alignItems: "center", gap: space.md },
  measureCopy: { flex: 1 },
  tools: { flexDirection: "row", justifyContent: "flex-end", gap: space.sm },
});

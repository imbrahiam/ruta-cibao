import { ORPCError } from "@orpc/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import {
  CircleCheck,
  Clock,
  Ruler,
  Share2,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  UserRound,
} from "lucide-react-native";
import { useRef } from "react";
import { Share, StyleSheet, View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { useMemberAction } from "@/features/auth/session";
import { ContentMenu } from "@/features/safety/content-menu";
import { useAgo } from "@/i18n/ago";
import { orpc } from "@/lib/api";
import { shareUrl } from "@/lib/share";
import { Button } from "@/ui/button";
import { Facts, timeFact, townFact } from "@/ui/facts";
import { haptic } from "@/ui/pressable";
import { SheetHeader } from "@/ui/sheet-header";
import { Card, IconButton } from "@/ui/surfaces";
import { Badge } from "@/ui/tags";
import { Text } from "@/ui/text";
import { space } from "@/ui/theme";
import { useToast } from "@/ui/toast";
import type { TrafficReport } from "./data";
import { TrafficBadge, trafficSignKind } from "./traffic-signs";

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

export function TrafficSummary({
  report,
  onClose,
  onConfirmed,
}: {
  report: TrafficReport;
  onClose: () => void;
  onConfirmed: (report: TrafficReport) => void;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const ago = useAgo();
  const toast = useToast();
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
        void haptic("success");
        if (result.status === "cleared")
          toast.show({ title: t("traffic.thanksCleared") });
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
      icon: ThumbsUp,
    },
    {
      verdict: "cleared",
      label: t(blocking ? "traffic.goneBlocked" : "traffic.gone"),
      count: shown.clearedCount,
      icon: ThumbsDown,
    },
  ] as const;
  const description = report.description?.trim();

  return (
    <View style={styles.wrap} testID="traffic-summary">
      <SheetHeader
        title={report.categoryName}
        onClose={onClose}
        leading={
          <TrafficBadge
            kind={trafficSignKind(report.categoryName, report.categoryIcon)}
            size={44}
          />
        }
      />
      <Facts
        facts={[
          townFact(report.municipalityName),
          timeFact(ago(report.createdAt)),
        ]}
      />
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
      {!report.isMine ? (
        <View style={styles.actions}>
          {answers.map(({ verdict, label, count, icon }) => {
            const chosen = shown.myVerdict === verdict;
            return (
              <View style={styles.answer} key={verdict}>
                <Button
                  label={
                    count > 0 ? `${label}  ${format.number(count)}` : label
                  }
                  icon={chosen ? CircleCheck : icon}
                  variant={chosen ? "tertiary" : "secondary"}
                  block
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
      ) : (
        <Facts
          facts={[
            shown.stillCount > 0 && {
              icon: ThumbsUp,
              text: t(
                blocking ? "traffic.stillBlockedVoices" : "traffic.stillVoices",
                { count: shown.stillCount },
              ),
            },
            shown.clearedCount > 0 && {
              icon: ThumbsDown,
              text: t(
                blocking
                  ? "traffic.goneBlockedVoices"
                  : "traffic.clearedVoices",
                { count: shown.clearedCount },
              ),
            },
          ]}
        />
      )}
      {!confirm.isPending && report.myVerdict ? (
        <Card>
          <Facts
            tone="accent"
            facts={[
              {
                icon: CircleCheck,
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
      <View style={styles.actions}>
        <Badge
          label={t(`traffic.severity.${report.severity ?? "minor"}`)}
          tone={blocking ? "danger" : "warning"}
        />
        {report.lengthMeters ? (
          <Badge
            label={t("traffic.length", { meters: report.lengthMeters })}
            icon={Ruler}
          />
        ) : null}
        <Badge
          icon={Clock}
          label={t("traffic.expires", {
            time: format.dateTime(new Date(report.expiresAt), "time"),
          })}
        />
      </View>
      <Facts
        facts={[
          {
            icon: UserRound,
            text: report.reportedBy
              ? t("traffic.reportedBy", { name: report.reportedBy })
              : t("traffic.reportedAnon"),
          },
          report.reporterResidentVerified && {
            icon: ShieldCheck,
            text: t("traffic.resident"),
          },
        ]}
      />
      <View style={styles.tools}>
        <IconButton
          icon={Share2}
          label={t("common.share")}
          onPress={() => {
            void Share.share({
              title: report.categoryName,
              message: `${report.categoryName}\n${shareUrl({ kind: "traffic", ref: report.id })}`,
            }).catch(() =>
              toast.show({ title: t("common.errorTitle"), tone: "error" }),
            );
          }}
        />
        {report.isMine ? null : (
          <ContentMenu
            target={{ kind: "traffic", ref: report.id }}
            onHidden={onClose}
          />
        )}
      </View>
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
  answer: { flexGrow: 1, flexBasis: 140 },
  tools: { flexDirection: "row", justifyContent: "flex-end", gap: space.sm },
});

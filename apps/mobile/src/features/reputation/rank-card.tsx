import type { ReputationOutput } from "@ruta/contracts";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { PillButton } from "@/ui/button";
import { Figure } from "@/ui/figure";
import { ProgressBar } from "@/ui/progress-bar";
import { RankEmblem } from "@/ui/reputation";
import { Card } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { space } from "@/ui/theme";
import { rankIndex, rankProgress } from "./use-reputation";

export function RankCard({
  reputation,
  onKnowMore,
}: {
  reputation: ReputationOutput;
  onKnowMore: () => void;
}) {
  const t = useTranslations("reputation");
  const next = reputation.next;
  const index = rankIndex(reputation);
  const step = reputation.ranks[index];

  const target = rankProgress(reputation);

  // The bar fills across the current rank's span (Guía at 75 to Leyenda at
  // 150), so its ends say where that span starts and stops, and the one
  // sentence under it counts what is left. The old caption counted points
  // into the span ("3 de 75 puntos hacia Leyenda") beside a total of 78,
  // which read as a contradiction. Read out, it is all one true sentence.
  const span = next && step && step.max !== null ? step : null;
  const progressLabel =
    span && next
      ? t("progressTo", {
          current: reputation.points,
          target: span.max ?? 0,
          rank: t(`rank.${next.id}`),
        })
      : t("progressTop");

  return (
    <Card style={styles.card} testID="rank-card">
      <View style={styles.head}>
        <RankEmblem rank={reputation.rank} size={44} />
        <View style={styles.headText}>
          <Text variant="title">
            {t("youAre", { rank: t(`rank.${reputation.rank}`) })}
          </Text>
          <Text variant="callout" tone="secondary">
            {t(`rankLine.${reputation.rank}`)}
          </Text>
        </View>
      </View>

      <Figure
        id="rank-card-points"
        value={reputation.points}
        unit={t("pointsLabel")}
        style={styles.points}
      />

      <View
        style={styles.progress}
        accessible
        accessibilityLabel={
          next
            ? `${progressLabel}. ${t("toNext", {
                points: next.pointsToGo,
                rank: t(`rank.${next.id}`),
              })}`
            : progressLabel
        }
      >
        <ProgressBar value={target} delay={150} />
        {span && next ? (
          <>
            <View style={styles.ends}>
              <RankEnd
                rank={reputation.rank}
                name={t(`rank.${reputation.rank}`)}
                points={span.min}
              />
              <RankEnd
                rank={next.id}
                name={t(`rank.${next.id}`)}
                points={span.max ?? 0}
                trailing
              />
            </View>
            <Text variant="callout" weight="600" tone="secondary">
              {t("toNext", {
                points: next.pointsToGo,
                rank: t(`rank.${next.id}`),
              })}
            </Text>
          </>
        ) : (
          <Text variant="callout" tone="secondary">
            {progressLabel}
          </Text>
        )}
      </View>

      <PillButton
        label={t("knowMore")}
        kind="tonal"
        compact
        fill={false}
        icon="chevronRight"
        onPress={onKnowMore}
        testID="rank-know-more"
      />
    </Card>
  );
}

/** One end of the bar: the rank's emblem, its name and the points it starts at. */
function RankEnd({
  rank,
  name,
  points,
  trailing = false,
}: {
  rank: ReputationOutput["rank"];
  name: string;
  points: number;
  trailing?: boolean;
}) {
  // The emblems sit on the card's edges, under the bar's two ends.
  const emblem = <RankEmblem rank={rank} size={24} />;
  return (
    <View style={styles.end}>
      {trailing ? null : emblem}
      <Text
        variant="callout"
        weight="600"
        numberOfLines={1}
        style={styles.endName}
      >
        {name}
      </Text>
      <Text variant="callout" tone="secondary" tabular>
        {points}
      </Text>
      {trailing ? emblem : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  head: { flexDirection: "row", alignItems: "center", gap: space.md },
  headText: { flex: 1, gap: space.xxs },
  points: { alignSelf: "flex-start" },
  progress: { gap: space.sm },
  ends: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: space.md,
  },
  end: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    flexShrink: 1,
  },
  endName: { flexShrink: 1 },
});

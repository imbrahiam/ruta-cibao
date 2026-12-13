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

  const progressLabel =
    next && step && step.max !== null
      ? t("progressTo", {
          current: reputation.points - step.min,
          target: step.max - step.min,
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

      <View style={styles.pointsRow} accessible>
        <Figure
          id="rank-card-points"
          value={reputation.points}
          unit={t("pointsLabel")}
        />
        {next ? (
          <View style={styles.toNext}>
            <RankEmblem rank={next.id} size={24} />
            <Text
              variant="callout"
              weight="600"
              tone="secondary"
              style={styles.toNextText}
            >
              {t("toNext", {
                points: next.pointsToGo,
                rank: t(`rank.${next.id}`),
              })}
            </Text>
          </View>
        ) : null}
      </View>

      <View
        style={styles.progress}
        accessible
        accessibilityLabel={progressLabel}
      >
        <ProgressBar value={target} delay={150} />
        <Text variant="callout" tone="secondary" tabular>
          {progressLabel}
        </Text>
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

const styles = StyleSheet.create({
  card: { gap: space.md },
  head: { flexDirection: "row", alignItems: "center", gap: space.md },
  headText: { flex: 1, gap: space.xxs },
  pointsRow: {
    alignItems: "flex-start",
    gap: space.sm,
  },
  toNext: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    flexShrink: 1,
  },
  toNextText: { flexShrink: 1 },
  progress: { gap: space.sm },
});

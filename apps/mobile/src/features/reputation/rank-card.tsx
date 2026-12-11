import type { ReputationOutput } from "@ruta/contracts";
import { ChevronRight } from "lucide-react-native";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
} from "react-native-reanimated";
import { useFormatter, useTranslations } from "use-intl";
import { PillButton } from "@/ui/button";
import { RankEmblem } from "@/ui/reputation";
import { Card } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";
import { rankIndex, rankProgress } from "./use-reputation";

export function RankCard({
  reputation,
  onKnowMore,
}: {
  reputation: ReputationOutput;
  onKnowMore: () => void;
}) {
  const { colors } = useTheme();
  const t = useTranslations("reputation");
  const reduced = useReducedMotion();
  const format = useFormatter();
  const next = reputation.next;
  const index = rankIndex(reputation);
  const step = reputation.ranks[index];

  const target = rankProgress(reputation);
  const progress = useSharedValue(reduced ? target : 0);
  useEffect(() => {
    progress.value = reduced
      ? target
      : withDelay(
          150,
          withSpring(target, { duration: 900, dampingRatio: 0.85 }),
        );
  }, [progress, reduced, target]);
  const fill = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  const progressLabel =
    next && step && step.max !== null
      ? t("progressTo", {
          current: reputation.points - step.min,
          target: step.max - step.min,
          rank: t(`rank.${next.id}`),
        })
      : t("progressTop");

  return (
    <Card style={styles.card}>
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
        <View style={styles.points}>
          <Text variant="figure">{format.number(reputation.points)}</Text>
          <Text tone="secondary">{t("pointsLabel")}</Text>
        </View>
        {next ? (
          <View style={styles.toNext}>
            <RankEmblem rank={next.id} size={24} />
            <Text
              variant="callout"
              weight="600"
              tone="secondary"
              numberOfLines={2}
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
        <View style={[styles.track, { backgroundColor: colors.paper3 }]}>
          <Animated.View
            style={[styles.fill, { backgroundColor: colors.accent }, fill]}
          />
        </View>
        <Text variant="callout" tone="secondary" tabular>
          {progressLabel}
        </Text>
      </View>

      <PillButton
        label={t("knowMore")}
        kind="tonal"
        compact
        fill={false}
        icon={ChevronRight}
        onPress={onKnowMore}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md, padding: 18 },
  head: { flexDirection: "row", alignItems: "center", gap: space.md - 4 },
  headText: { flex: 1, gap: 1 },
  pointsRow: {
    alignItems: "flex-start",
    gap: space.sm,
  },
  points: { flexShrink: 1, gap: space.xs },
  toNext: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 1,
  },
  progress: { gap: 6 },
  track: { height: 8, borderRadius: radius.pill, overflow: "hidden" },
  fill: { height: "100%", borderRadius: radius.pill },
});

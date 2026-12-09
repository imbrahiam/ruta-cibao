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
import { useTranslations } from "use-intl";
import { PillButton } from "@/ui/button";
import { RankEmblem } from "@/ui/reputation";
import { Card } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";
import {
  RANK_TINT,
  rankIndex,
  rankProgress,
  useReputationLabels,
} from "./use-reputation";

/**
 * The four ranks as a ladder: each one's emblem in its own colour once
 * reached, and the points it starts at. Used by the rank card and the rank
 * sheet's header.
 */
export function RankLadder({ reputation }: { reputation: ReputationOutput }) {
  const { colors } = useTheme();
  const t = useTranslations("reputation");
  const labels = useReputationLabels();
  const index = rankIndex(reputation);
  const count = reputation.ranks.length;
  const edge = `${50 / count}%` as const;
  const walked = count > 1 ? (index / (count - 1)) * 100 : 0;
  return (
    <View>
      {/* The rail between stops, behind the emblems: walked in ink, still to walk in grey. */}
      <View
        style={[
          styles.rail,
          { left: edge, right: edge, backgroundColor: colors.paper3 },
        ]}
      >
        <View
          style={{
            width: `${walked}%`,
            height: "100%",
            borderRadius: 2,
            backgroundColor: colors.textDisabled,
          }}
        />
      </View>
      <View style={styles.stops}>
        {reputation.ranks.map((step, i) => (
          <View
            key={step.id}
            style={styles.stop}
            accessible
            accessibilityLabel={`${labels.rank(step.id)}, ${t("rangeFrom", { min: step.min })}`}
          >
            <View style={styles.emblemSlot}>
              <RankEmblem
                rank={step.id}
                size={i === index ? 34 : 28}
                reached={i <= index}
                ring
              />
            </View>
            <Text
              variant="callout"
              weight={i === index ? "600" : "500"}
              tone={i === index ? "primary" : "secondary"}
              numberOfLines={1}
            >
              {labels.rank(step.id)}
            </Text>
            <Text variant="callout" tone="tertiary" tabular numberOfLines={1}>
              {t("rangeFrom", { min: step.min })}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * Where you stand: your rank with its emblem and its line, your points as the
 * one big number, the way to the next rank, and the ladder.
 */
export function RankCard({
  reputation,
  onKnowMore,
}: {
  reputation: ReputationOutput;
  onKnowMore: () => void;
}) {
  const { colors } = useTheme();
  const t = useTranslations("reputation");
  const labels = useReputationLabels();
  const reduced = useReducedMotion();
  const tint = RANK_TINT[reputation.rank];
  const next = reputation.next;
  const step = reputation.ranks[rankIndex(reputation)];

  const progress = useSharedValue(reduced ? rankProgress(reputation) : 0);
  const target = rankProgress(reputation);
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
          rank: labels.rank(next.id),
        })
      : t("progressTop");

  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <RankEmblem rank={reputation.rank} size={44} />
        <View style={styles.headText}>
          <Text variant="title">
            {t("youAre", { rank: labels.rank(reputation.rank) })}
          </Text>
          <Text variant="callout" tone="secondary">
            {labels.rankLine(reputation.rank)}
          </Text>
        </View>
      </View>

      <View style={styles.pointsRow} accessible>
        <View style={styles.points}>
          <Text style={styles.bigNumber} weight="700" tabular>
            {reputation.points}
          </Text>
          <Text tone="secondary">{t("pointsLabel")}</Text>
        </View>
        {next ? (
          <View style={styles.toNext}>
            <RankEmblem rank={next.id} size={24} />
            <Text
              variant="callout"
              weight="600"
              style={{ color: RANK_TINT[next.id] }}
              numberOfLines={2}
            >
              {t("toNext", {
                points: next.pointsToGo,
                rank: labels.rank(next.id),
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
            style={[styles.fill, { backgroundColor: tint }, fill]}
          />
        </View>
        <Text variant="callout" tone="secondary" tabular>
          {progressLabel}
        </Text>
      </View>

      <RankLadder reputation={reputation} />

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
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: space.sm,
  },
  points: { flexDirection: "row", alignItems: "baseline", gap: 6 },
  bigNumber: { fontSize: 40, lineHeight: 46 },
  toNext: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 1,
    maxWidth: "55%",
  },
  progress: { gap: 6 },
  track: { height: 8, borderRadius: radius.pill, overflow: "hidden" },
  fill: { height: "100%", borderRadius: radius.pill },
  rail: { position: "absolute", top: 15.5, height: 3, borderRadius: 2 },
  stops: { flexDirection: "row" },
  stop: { flex: 1, alignItems: "center", gap: 2 },
  emblemSlot: {
    height: 34,
    marginBottom: 4,
    alignItems: "center",
    justifyContent: "center",
  },
});

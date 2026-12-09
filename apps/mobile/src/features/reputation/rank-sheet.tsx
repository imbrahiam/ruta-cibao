import { ScrollView, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { Icon } from "@/ui/icon";
import { RowGroup } from "@/ui/list";
import { RankEmblem } from "@/ui/reputation";
import { SheetHeader } from "@/ui/sheet-header";
import { Skeleton } from "@/ui/states";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";
import {
  KIND_GLYPHS,
  rankIndex,
  useReputation,
  useReputationLabels,
} from "./use-reputation";

/**
 * How the ranks work: each one with its emblem and where it starts, and what
 * earns points with your own count beside it.
 */
export function RankSheet() {
  const { colors } = useTheme();
  const t = useTranslations("reputation");
  const labels = useReputationLabels();
  const { data: reputation } = useReputation();
  const index = reputation ? rankIndex(reputation) : 0;

  return (
    <ScrollView
      style={{ backgroundColor: colors.grouped }}
      contentContainerStyle={styles.content}
    >
      <SheetHeader title={t("rankSheetTitle")} />
      <Text tone="secondary">{t("rankSheetBody")}</Text>
      {reputation ? (
        <>
          <RowGroup>
            {reputation.ranks.map((step, i) => (
              <View
                key={step.id}
                style={styles.row}
                accessible
                accessibilityLabel={`${labels.rank(step.id)}, ${labels.rankLine(step.id)}, ${t("rangeFrom", { min: step.min })}`}
              >
                <RankEmblem rank={step.id} size={34} reached={i <= index} />
                <View style={styles.rowText}>
                  <Text
                    variant={
                      step.id === reputation.rank ? "bodyStrong" : "body"
                    }
                  >
                    {labels.rank(step.id)}
                  </Text>
                  <Text variant="callout" tone="tertiary">
                    {labels.rankLine(step.id)}
                  </Text>
                </View>
                <Text variant="callout" weight="500" tone="tertiary" tabular>
                  {t("rangeFrom", { min: step.min })}
                </Text>
              </View>
            ))}
          </RowGroup>
          <RowGroup>
            {reputation.breakdown.map((line) => (
              <View
                key={line.kind}
                style={styles.row}
                accessible
                accessibilityLabel={`${labels.kind(line.kind)}, ${t("yours", { count: line.count })}, ${t("pointsEach", { points: line.each })}`}
              >
                <View style={styles.glyph}>
                  <Icon
                    as={KIND_GLYPHS[line.kind]}
                    size={20}
                    strokeWidth={1.75}
                  />
                </View>
                <View style={styles.rowText}>
                  <Text>{labels.kind(line.kind)}</Text>
                  <Text variant="callout" tone="tertiary">
                    {t("yours", { count: line.count })}
                  </Text>
                </View>
                <View
                  style={[styles.points, { backgroundColor: colors.brandSoft }]}
                >
                  <Text variant="callout" weight="700" tone="accent" tabular>
                    {t("pointsEach", { points: line.each })}
                  </Text>
                </View>
              </View>
            ))}
          </RowGroup>
        </>
      ) : (
        <View style={styles.loading}>
          <Skeleton height={176} rounded={radius.card} />
          <Skeleton height={300} rounded={radius.card} />
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: space.gutter,
    paddingTop: space.lg,
    paddingBottom: space.xl,
    gap: space.md,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md - 4,
    minHeight: 56,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  rowText: { flex: 1, gap: 1 },
  glyph: { width: 34, alignItems: "center" },
  points: {
    minWidth: 44,
    height: 30,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  loading: { gap: space.md },
});

import type { ReputationOutput } from "@ruta/contracts";
import { router } from "expo-router";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useTranslations } from "use-intl";
import { PressableScale } from "@/ui/pressable";
import { BadgeSeal } from "@/ui/reputation";
import { Card } from "@/ui/surfaces";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { space, TYPE_CAP, type, useLargeText } from "@/ui/theme";

/**
 * The seals in a grid; each opens its own sheet. Seven never fill whole rows
 * of four or three, so the last row is centred under the full ones instead of
 * ending on an empty slot. Every name sits in the same two-line box, top
 * aligned, so the counts under them share one line across a row.
 */
export function BadgesCard({ reputation }: { reputation: ReputationOutput }) {
  const t = useTranslations("reputation");
  const { width, fontScale } = useWindowDimensions();
  const largeText = useLargeText();
  const earned = reputation.badges.filter((badge) => badge.earned).length;
  const cellWidth = largeText
    ? "50%"
    : width / fontScale < 380
      ? "33.333%"
      : "25%";
  const nameBox =
    2 * type.callout.lineHeight * Math.min(fontScale, TYPE_CAP.callout);
  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <Text variant="title" accessibilityRole="header">
          {t("badgesTitle")}
        </Text>
        <StatusTag
          icon="verified"
          tone={earned === reputation.badges.length ? "accent" : "neutral"}
          label={t("badgesCount", {
            earned,
            total: reputation.badges.length,
          })}
        />
      </View>
      <View style={styles.grid}>
        {reputation.badges.map((badge) => (
          <View key={badge.id} style={[styles.cell, { width: cellWidth }]}>
            <PressableScale
              haptic="none"
              testID={`badge-${badge.id}`}
              onPress={() =>
                router.push({
                  pathname: "/account/badge/[id]",
                  params: { id: badge.id },
                })
              }
              accessibilityRole="button"
              accessibilityLabel={t(`badge.${badge.id}.title`)}
              accessibilityValue={{
                text: badge.earned
                  ? t("badgeEarned")
                  : t("badgeProgress", {
                      current: badge.current,
                      target: badge.target,
                    }),
              }}
              style={styles.badge}
            >
              <BadgeSeal id={badge.id} earned={badge.earned} size={58} />
              <Text
                variant="callout"
                weight={badge.earned ? "600" : "500"}
                tone={badge.earned ? "primary" : "secondary"}
                align="center"
                numberOfLines={2}
                style={{ height: nameBox }}
              >
                {t(`badge.${badge.id}.title`)}
              </Text>
              {badge.earned ? null : (
                <Text variant="callout" tone="secondary" tabular>
                  {badge.current}/{badge.target}
                </Text>
              )}
            </PressableScale>
          </View>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  head: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    rowGap: space.md,
  },
  cell: { paddingHorizontal: space.xxs },
  badge: {
    alignItems: "center",
    justifyContent: "flex-start",
    gap: space.sm,
    minHeight: 44,
  },
});

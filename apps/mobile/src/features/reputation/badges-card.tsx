import type { ReputationOutput } from "@ruta/contracts";
import { router } from "expo-router";
import { BadgeCheck } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { Icon } from "@/ui/icon";
import { PressableScale } from "@/ui/pressable";
import { BadgeSeal } from "@/ui/reputation";
import { Card } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";
import { earnedBadges, useReputationLabels } from "./use-reputation";

/** Seven seals in a grid; each opens its own sheet. */
export function BadgesCard({ reputation }: { reputation: ReputationOutput }) {
  const { colors } = useTheme();
  const t = useTranslations("reputation");
  const labels = useReputationLabels();
  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <Text variant="heading" accessibilityRole="header">
          {t("badgesTitle")}
        </Text>
        <View style={[styles.count, { backgroundColor: colors.brandSoft }]}>
          <Icon as={BadgeCheck} size={16} color="accent" />
          <Text variant="callout" weight="600" tone="accent">
            {t("badgesCount", {
              earned: earnedBadges(reputation),
              total: reputation.badges.length,
            })}
          </Text>
        </View>
      </View>
      <View style={styles.grid}>
        {reputation.badges.map((badge) => (
          <View key={badge.id} style={styles.cell}>
            <PressableScale
              haptic="selection"
              onPress={() =>
                router.push({
                  pathname: "/account/badge/[id]",
                  params: { id: badge.id },
                })
              }
              accessibilityRole="button"
              accessibilityLabel={labels.badgeTitle(badge.id)}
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
              >
                {labels.badgeTitle(badge.id)}
              </Text>
              {badge.earned ? null : (
                <Text variant="callout" tone="tertiary" tabular>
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
  card: { gap: space.md, padding: 18 },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
  },
  count: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
  },
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: space.md },
  cell: { width: "25%", paddingHorizontal: 2 },
  badge: { alignItems: "center", gap: 6, minHeight: 44 },
});

import { BadgeCheck } from "lucide-react-native";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useTranslations } from "use-intl";
import { Icon } from "@/ui/icon";
import { haptic } from "@/ui/pressable";
import { type BadgeId, BadgeSeal } from "@/ui/reputation";
import { SheetHeader } from "@/ui/sheet-header";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";
import { useReputation, useReputationLabels } from "./use-reputation";

/** One badge: its seal settling into place, how to earn it, and how far along you are. */
export function BadgeSheet({ id }: { id: BadgeId }) {
  const { colors } = useTheme();
  const t = useTranslations("reputation");
  const labels = useReputationLabels();
  const reduced = useReducedMotion();
  const { data: reputation } = useReputation();
  const badge = reputation?.badges.find((entry) => entry.id === id);
  const earned = badge?.earned ?? false;

  const settle = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) {
      settle.value = 1;
    } else {
      settle.value = withSpring(1, { duration: 550, dampingRatio: 0.55 });
    }
  }, [reduced, settle]);
  useEffect(() => {
    if (earned) haptic("success");
  }, [earned]);

  const seal = useAnimatedStyle(() => ({
    transform: [
      { scale: 0.8 + 0.2 * settle.value },
      { rotate: `${earned ? -12 * (1 - settle.value) : 0}deg` },
    ],
  }));

  const fraction =
    badge && badge.target > 0 ? Math.min(1, badge.current / badge.target) : 0;

  return (
    <View style={[styles.sheet, { backgroundColor: colors.grouped }]}>
      <SheetHeader title={t("badgesTitle")} />
      <View style={styles.body}>
        <Animated.View style={seal}>
          <BadgeSeal id={id} earned={earned} size={108} />
        </Animated.View>
        <Text variant="title" align="center">
          {labels.badgeTitle(id)}
        </Text>
        <Text tone="secondary" align="center" style={styles.how}>
          {labels.badgeHow(id)}
        </Text>
        {earned ? (
          <View style={[styles.chip, { backgroundColor: colors.brandSoft }]}>
            <Icon as={BadgeCheck} size={18} color="accent" />
            <Text variant="label" weight="600" tone="accent">
              {t("badgeEarned")}
            </Text>
          </View>
        ) : badge ? (
          <View
            style={styles.progress}
            accessible
            accessibilityLabel={t("badgeProgress", {
              current: badge.current,
              target: badge.target,
            })}
          >
            <View style={[styles.track, { backgroundColor: colors.paper3 }]}>
              <View
                style={[
                  styles.fill,
                  {
                    width: `${fraction * 100}%`,
                    backgroundColor: colors.accent,
                  },
                ]}
              />
            </View>
            <Text variant="callout" weight="500" tone="secondary" tabular>
              {t("badgeProgress", {
                current: badge.current,
                target: badge.target,
              })}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    padding: space.gutter,
    paddingTop: space.lg,
    paddingBottom: space.xl,
    gap: space.md,
  },
  body: { alignItems: "center", gap: space.md - 2 },
  how: { paddingHorizontal: space.md },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
  },
  progress: { alignItems: "center", gap: 6, alignSelf: "stretch" },
  track: {
    width: 180,
    height: 8,
    borderRadius: radius.pill,
    overflow: "hidden",
  },
  fill: { height: "100%", borderRadius: radius.pill },
});

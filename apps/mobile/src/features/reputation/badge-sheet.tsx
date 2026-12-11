import { BadgeCheck, UserRound } from "lucide-react-native";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { isNetworkError } from "@/features/offline/fallback";
import { haptic } from "@/ui/pressable";
import { type BadgeId, BadgeSeal } from "@/ui/reputation";
import { SheetHeader } from "@/ui/sheet-header";
import { ErrorStateView, Skeleton, StateView } from "@/ui/states";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";
import { sheetContent } from "./sheet-style";
import { useReputation } from "./use-reputation";

/** One badge: its seal settling into place, how to earn it, and how far along you are. */
export function BadgeSheet({ id }: { id: BadgeId }) {
  const { colors } = useTheme();
  const t = useTranslations("reputation");
  const reduced = useReducedMotion();
  const ta = useTranslations("account");
  const { signedIn, isPending } = useMe();
  const query = useReputation();
  const { data: reputation } = query;
  const offline = query.fetchStatus === "paused";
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
  const progressLabel = badge
    ? t("badgeProgress", { current: badge.current, target: badge.target })
    : undefined;

  return (
    <View style={[sheetContent, { backgroundColor: colors.page }]}>
      <SheetHeader title={t("badgesTitle")} />
      <View style={styles.body}>
        <Animated.View style={seal}>
          <BadgeSeal id={id} earned={earned} size={108} />
        </Animated.View>
        <Text variant="title" align="center">
          {t(`badge.${id}.title`)}
        </Text>
        <Text tone="secondary" align="center" style={styles.how}>
          {t(`badge.${id}.how`)}
        </Text>
        {badge ? (
          <>
            <Text
              variant="figure"
              align="center"
              accessibilityLabel={progressLabel}
            >
              {badge.current}/{badge.target}
            </Text>
            {earned ? (
              <StatusTag
                icon={BadgeCheck}
                tone="success"
                label={t("badgeEarned")}
              />
            ) : (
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
            )}
          </>
        ) : isPending || (signedIn && query.isPending && !offline) ? (
          <Skeleton width={120} height={56} />
        ) : !signedIn ? (
          <StateView icon={UserRound} title={ta("signedOutTitle")} />
        ) : !reputation ? (
          <ErrorStateView
            offline={offline || isNetworkError(query.error)}
            onRetry={() => void query.refetch()}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { alignItems: "center", gap: space.md - 2 },
  how: { paddingHorizontal: space.md },
  track: {
    width: 180,
    height: 8,
    borderRadius: radius.pill,
    overflow: "hidden",
  },
  fill: { height: "100%", borderRadius: radius.pill },
});

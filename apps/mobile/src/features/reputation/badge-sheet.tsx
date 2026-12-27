import { router } from "expo-router";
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
import { Figure } from "@/ui/figure";
import { ProgressBar } from "@/ui/progress-bar";
import { type BadgeId, BadgeSeal } from "@/ui/reputation";
import { SheetHeader } from "@/ui/sheet-header";
import { ErrorStateView, Reveal, Skeleton, StateView } from "@/ui/states";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { space, spring, useTheme } from "@/ui/theme";
import { sheetContent } from "./sheet-style";
import { useReputation } from "./use-reputation";

/** One badge: its seal settling into place, how to earn it, and how far along you are. */
export function BadgeSheet({ id }: { id: BadgeId }) {
  const { colors } = useTheme();
  const t = useTranslations("reputation");
  const reduced = useReducedMotion();
  const ta = useTranslations("account");
  const tc = useTranslations("common");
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
      settle.value = withSpring(1, spring.pop);
    }
  }, [reduced, settle]);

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
          <Reveal style={styles.reveal}>
            <View style={styles.progress}>
              <Figure
                id={`badge-${id}`}
                value={badge.current}
                unit={t("badgeOf", { target: badge.target })}
                accessibilityLabel={progressLabel}
              />
            </View>
            {earned ? (
              <StatusTag
                icon="verified"
                tone="success"
                label={t("badgeEarned")}
              />
            ) : (
              <View style={styles.bar}>
                <ProgressBar value={fraction} />
              </View>
            )}
          </Reveal>
        ) : isPending || (signedIn && query.isPending && !offline) ? (
          <View style={styles.progress} accessibilityLabel={tc("loading")}>
            <Skeleton width={120} height={56} />
            <Skeleton height={8} rounded={4} />
          </View>
        ) : !signedIn ? (
          <StateView
            icon="user"
            title={ta("signedOutTitle")}
            body={ta("signedOutBody")}
            action={{
              label: ta("signIn"),
              icon: "logIn",
              onPress: () => router.push("/sign-in"),
            }}
          />
        ) : !reputation ? (
          <ErrorStateView
            layout="inline"
            offline={offline || isNetworkError(query.error)}
            onRetry={() => void query.refetch()}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { alignItems: "center", gap: space.md },
  progress: { alignSelf: "stretch", alignItems: "center", gap: space.md },
  bar: { alignSelf: "stretch" },
  reveal: { alignSelf: "stretch", alignItems: "center", gap: space.md },
  how: { paddingHorizontal: space.md },
});

import { type Href, router, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { useMe, useMemberAction } from "@/features/auth/session";
import { MineList } from "@/features/contributions/mine-list";
import { CONTRIBUTE_OPTIONS, KIND_TONE } from "@/features/contributions/status";
import { useReputation } from "@/features/reputation/use-reputation";
import { BrandHeader } from "@/ui/brand-header";
import { PillButton } from "@/ui/button";
import { Figure } from "@/ui/figure";
import { Icon } from "@/ui/icon";
import { RowGroup } from "@/ui/list";
import { PressableScale } from "@/ui/pressable";
import { RankEmblem } from "@/ui/reputation";
import { Skeleton } from "@/ui/states";
import { IconButton } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { badgeColors, space, useTheme } from "@/ui/theme";

/** Declared by `app/notifications.tsx`. */
const NOTIFICATIONS = "/notifications" as Href;

/**
 * Aportes: your standing, then "Mis aportes" (what you sent and where it
 * stands), then the three ways to contribute in the contribute sheet's order.
 * Notifications live behind the bell; an old link to the inbox
 * (`?section=inbox`) opens them.
 */
export default function ContributionsScreen() {
  const t = useTranslations("contributions");
  const { colors } = useTheme();
  const { left, right } = useSafeAreaInsets();
  const contentMargins = { marginLeft: left, marginRight: right };
  const { signedIn, isPending } = useMe();
  const asMember = useMemberAction();
  const { section } = useLocalSearchParams<{ section?: string }>();

  useEffect(() => {
    if (section !== "inbox") return;
    router.setParams({ section: undefined });
    router.push(NOTIFICATIONS);
  }, [section]);

  if (!isPending && !signedIn) {
    // What you can do here, shown before asking you to sign in: each row is
    // a real action, and signing in is the one way to start any of them.
    return (
      <View style={[styles.screen, { backgroundColor: colors.page }]}>
        <BrandHeader title={t("title")} />
        <ScrollView
          style={contentMargins}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.signedOut}
        >
          <Text variant="lead">{t("signedOutBody")}</Text>
          <ContributeOptions
            title={t("signedOutExamples")}
            onChoose={(href) => asMember(() => router.push(href))}
          />
          <PillButton
            label={t("signIn")}
            icon="user"
            onPress={() => router.push("/sign-in")}
            testID="contributions-sign-in"
          />
          <View style={styles.note}>
            <Icon name="globe" size={18} color="textTertiary" />
            <Text variant="callout" tone="secondary" style={styles.noteText}>
              {t("signedOutPublic")}
            </Text>
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      <BrandHeader
        title={t("title")}
        trailing={
          <IconButton
            icon="plus"
            label={t("contribute")}
            variant="floating"
            size={44}
            onPress={() => router.push("/contribute")}
            testID="contribute-open"
          />
        }
      />
      <View style={[styles.flex, contentMargins]}>
        <MineList
          header={<Standing />}
          footer={
            <ContributeOptions
              title={t("contribute")}
              onChoose={(href) => router.push(href)}
            />
          }
        />
      </View>
    </View>
  );
}

/**
 * Your points as the screen's figure, your rank's emblem and how far the next
 * rank is. The whole block opens how ranks work.
 */
function Standing() {
  const tr = useTranslations("reputation");
  const reputation = useReputation();
  const points = reputation.data?.points;
  const rank = reputation.data?.rank;
  const next = reputation.data?.next;

  if (reputation.isPending) {
    return <Skeleton width={180} height={80} rounded={12} />;
  }
  if (points === undefined || !rank) return null;

  const progress = next
    ? tr("toNext", { points: next.pointsToGo, rank: tr(`rank.${next.id}`) })
    : tr("top");
  return (
    <PressableScale
      onPress={() => router.push("/account/rank")}
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={[
        tr("points", { count: points }),
        tr(`rank.${rank}`),
        progress,
      ].join(". ")}
      accessibilityHint={tr("knowMore")}
      style={styles.standing}
    >
      <Figure
        id="my-points"
        value={points}
        unit={tr("pointsLabel")}
        size="figureSm"
      />
      <View style={styles.rankRow}>
        <RankEmblem rank={rank} size={28} />
        <Text variant="lead" tone="secondary" style={styles.flex}>
          {progress}
        </Text>
        <Icon name="chevronRight" size={18} color="textTertiary" />
      </View>
    </PressableScale>
  );
}

/**
 * The three ways to contribute as one group of rows, in the contribute
 * sheet's order and with its tile colours.
 */
function ContributeOptions({
  title,
  onChoose,
}: {
  title: string;
  onChoose: (href: Href) => void;
}) {
  const t = useTranslations("contributions");
  const { colors, scheme } = useTheme();
  return (
    <View style={styles.section}>
      <Text variant="title" accessibilityRole="header">
        {title}
      </Text>
      <RowGroup>
        {CONTRIBUTE_OPTIONS.map((option) => {
          const look = badgeColors(KIND_TONE[option.key], scheme);
          return (
            <Pressable
              key={option.key}
              onPress={() => onChoose(option.href)}
              accessibilityRole="button"
              accessibilityLabel={`${t(option.title)}. ${t(option.body)}`}
              testID={`contributions-${option.key}`}
              style={({ pressed }) => [
                styles.option,
                pressed && { backgroundColor: colors.paper3 },
              ]}
            >
              <View style={[styles.tile, { backgroundColor: look.wash }]}>
                <Icon
                  name={option.icon}
                  size={20}
                  color={look.ink}
                  weight="semibold"
                />
              </View>
              <View style={styles.optionText}>
                <Text variant="bodyStrong">{t(option.title)}</Text>
                <Text variant="callout" tone="secondary" numberOfLines={2}>
                  {t(option.body)}
                </Text>
              </View>
              <Icon name="chevronRight" size={18} color="textTertiary" />
            </Pressable>
          );
        })}
      </RowGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  standing: { gap: space.sm + 4, paddingTop: space.sm },
  rankRow: { flexDirection: "row", alignItems: "center", gap: space.sm + 2 },
  section: { gap: space.sm + 4 },
  option: {
    minHeight: 56,
    paddingHorizontal: space.md,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  tile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  optionText: { flex: 1, gap: 2 },
  signedOut: {
    gap: space.lg,
    paddingHorizontal: space.gutter,
    paddingTop: space.md,
    paddingBottom: space.xxl,
  },
  note: { flexDirection: "row", alignItems: "center", gap: space.sm + 2 },
  noteText: { flex: 1 },
});

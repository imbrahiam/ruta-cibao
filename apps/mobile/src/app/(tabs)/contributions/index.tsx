import { type Href, router } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { useMe, useMemberAction } from "@/features/auth/session";
import { ContributeOptions } from "@/features/contributions/contribute-options";
import { MineList } from "@/features/contributions/mine-list";
import { SignedOutContributions } from "@/features/contributions/signed-out";
import { useReputation } from "@/features/reputation/use-reputation";
import { queryState } from "@/lib/query";
import { BrandHeader } from "@/ui/brand-header";
import { Figure } from "@/ui/figure";
import { Icon } from "@/ui/icon";
import { GroupHeader } from "@/ui/list";
import { RankEmblem } from "@/ui/reputation";
import { useScrollEdge } from "@/ui/scroll-edge";
import { ErrorStateView, Skeleton, SkeletonLine } from "@/ui/states";
import { Card, IconButton } from "@/ui/surfaces";
import { TabScrollMarker } from "@/ui/tab-scroll";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";

/**
 * Aportes: your standing, then "Mis aportes" (what you sent and where it
 * stands), then the three ways to contribute in the contribute sheet's order.
 * Notifications live behind the bell; an old link to the inbox
 * (`?section=inbox`) opens them through `redirectSystemLink`.
 */
export default function ContributionsScreen() {
  const t = useTranslations("contributions");
  const { colors } = useTheme();
  const { left, right, bottom } = useSafeAreaInsets();
  const [visible, setVisible] = useState(0);
  const contentMargins = { marginLeft: left, marginRight: right };
  const { signedIn, isPending } = useMe();
  const asMember = useMemberAction();
  const { scrolled, onScroll } = useScrollEdge();
  if (isPending) {
    // Who is asking is not known yet: neither the signed-out tour nor a
    // contributions query that a signed-out person would see fail.
    return (
      <View style={[styles.screen, { backgroundColor: colors.page }]}>
        <BrandHeader title={t("title")} scrolled={scrolled} />
        <View style={[styles.signedOut, contentMargins]}>
          <StandingSkeleton />
        </View>
      </View>
    );
  }
  if (!isPending && !signedIn) {
    // What you can do here, shown before asking you to sign in: each row is
    // a real action, and signing in is the one way to start any of them.
    return (
      <View style={[styles.screen, { backgroundColor: colors.page }]}>
        <BrandHeader title={t("title")} scrolled={scrolled} />
        <TabScrollMarker style={contentMargins}>
          <ScrollView
            contentInsetAdjustmentBehavior="automatic"
            onLayout={(event) => setVisible(event.nativeEvent.layout.height)}
            contentContainerStyle={[
              styles.signedOut,
              // At least the height left above the tab bar, which the tour
              // spreads over (the system inset leaves it out of the layout).
              visible > 0 && {
                minHeight: visible - TAB_BAR_ROW - bottom,
              },
            ]}
            onScroll={onScroll}
            scrollEventThrottle={16}
          >
            <SignedOutContributions
              onPick={(href) => asMember(() => router.push(href))}
            />
          </ScrollView>
        </TabScrollMarker>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      <BrandHeader
        title={t("title")}
        scrolled={scrolled}
        trailing={
          <IconButton
            icon="plus"
            label={t("contribute")}
            variant="glass"
            onPress={() => router.push("/contribute")}
            testID="contribute-open"
          />
        }
      />
      <View style={styles.flex}>
        <MineList
          onScroll={onScroll}
          header={<Standing />}
          footer={
            <ContributeSection
              title={t("contribute")}
              onPick={(href) => router.push(href)}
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

  // Offline with nothing cached the query waits (paused): no standing to show.
  const state = queryState(reputation);
  if (state === "loading") return <StandingSkeleton />;
  if (state === "error" || state === "offline") {
    return (
      <ErrorStateView
        layout="inline"
        error={reputation.error}
        offline={state === "offline"}
        onRetry={() => void reputation.refetch()}
      />
    );
  }
  if (points === undefined || !rank) return null;

  const progress = next
    ? tr("toNext", { points: next.pointsToGo, rank: tr(`rank.${next.id}`) })
    : tr("top");
  return (
    <Card
      onPress={() => router.push("/account/rank")}
      style={styles.standing}
      testID="contributions-standing"
      accessibilityLabel={[
        tr("points", { count: points }),
        tr(`rank.${rank}`),
        progress,
      ].join(". ")}
      accessibilityHint={tr("knowMore")}
    >
      <Figure
        id="my-points"
        value={points}
        unit={tr("pointsLabel")}
        size="figure"
      />
      <View style={styles.rankRow}>
        <RankEmblem rank={rank} size={28} />
        <Text variant="lead" tone="secondary" style={styles.flex}>
          {progress}
        </Text>
        <Icon name="chevronRight" size={18} color="textTertiary" />
      </View>
    </Card>
  );
}

/** The figure's place while it loads: the figure's line, then the rank's row. */
function StandingSkeleton() {
  return (
    <View style={styles.standing}>
      <Skeleton width={120} height={44} />
      <View style={styles.rankRow}>
        <Skeleton width={28} height={28} rounded={radius.pill} />
        <View style={styles.flex}>
          <SkeletonLine width="55%" />
        </View>
      </View>
    </View>
  );
}

/** The three ways to contribute under a title, the same card the "+" sheet shows. */
function ContributeSection({
  title,
  onPick,
}: {
  title: string;
  onPick: (href: Href) => void;
}) {
  return (
    <View>
      <GroupHeader title={title} />
      <ContributeOptions idPrefix="contributions" onPick={onPick} />
    </View>
  );
}

/** The system tab bar's row above the home indicator, in points. */
const TAB_BAR_ROW = 49;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  standing: { gap: space.md, marginTop: space.sm },
  rankRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  signedOut: {
    paddingHorizontal: space.gutter,
    paddingTop: space.md,
    paddingBottom: space.lg,
  },
});

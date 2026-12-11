import { router, useLocalSearchParams } from "expo-router";
import {
  CheckCheck,
  Globe,
  MapPinPlus,
  MessageSquareText,
  Plus,
  TriangleAlert,
  UserRound,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFormatter, useTranslations } from "use-intl";
import { useMe, useMemberAction } from "@/features/auth/session";
import { InboxList } from "@/features/contributions/inbox-list";
import { MineList } from "@/features/contributions/mine-list";
import { useMarkRead, useNotices } from "@/features/contributions/notices";
import { useReputation } from "@/features/reputation/use-reputation";
import { usePendingLink } from "@/lib/deep-links";
import { BrandHeader } from "@/ui/brand-header";
import { PillButton } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { ListRow, ListSection } from "@/ui/list";
import { RankEmblem } from "@/ui/reputation";
import { Skeleton } from "@/ui/states";
import { IconButton } from "@/ui/surfaces";
import { Chip } from "@/ui/tags";
import { Text } from "@/ui/text";
import { space, useTheme } from "@/ui/theme";

type Section = "mine" | "inbox";

export default function ContributionsScreen() {
  const t = useTranslations("contributions");
  const tn = useTranslations("notifications");
  const tr = useTranslations("reputation");
  const format = useFormatter();
  const { colors } = useTheme();
  const { left, right } = useSafeAreaInsets();
  const contentMargins = { marginLeft: left, marginRight: right };
  const { signedIn, isPending } = useMe();
  const asMember = useMemberAction();
  const { section: requested } = useLocalSearchParams<{ section?: string }>();
  const [section, setSection] = useState<Section>("mine");
  const notices = useNotices();
  const markRead = useMarkRead();
  const reputation = useReputation();
  const unread = notices.data?.unread ?? 0;

  // A link to Aportes (a notification tap) lands on the inbox and refreshes it.
  const link = usePendingLink();
  const linked = link?.target.kind === "contributions";
  useEffect(() => {
    if (requested === "inbox" || linked) {
      setSection("inbox");
      void notices.refetch();
    }
  }, [requested, linked, notices.refetch]);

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
          <ListSection title={t("signedOutExamples")}>
            <ListRow
              icon={TriangleAlert}
              title={t("exampleTrafficTitle")}
              subtitle={t("exampleTrafficBody")}
              onPress={() => asMember(() => router.push("/contribute/traffic"))}
            />
            <ListRow
              icon={MapPinPlus}
              title={t("examplePlaceTitle")}
              subtitle={t("examplePlaceBody")}
              onPress={() => asMember(() => router.push("/contribute/place"))}
            />
            <ListRow
              icon={MessageSquareText}
              title={t("exampleCaseTitle")}
              subtitle={t("exampleCaseBody")}
              onPress={() => asMember(() => router.push("/consultation/new"))}
            />
          </ListSection>
          <PillButton
            label={t("signIn")}
            icon={UserRound}
            onPress={() => router.push("/sign-in")}
            testID="contributions-sign-in"
          />
          <View style={styles.note}>
            <Icon as={Globe} size={18} color="textTertiary" />
            <Text variant="callout" tone="secondary" style={styles.noteText}>
              {t("signedOutPublic")}
            </Text>
          </View>
        </ScrollView>
      </View>
    );
  }

  const points = reputation.data?.points;
  const rank = reputation.data?.rank;
  const next = reputation.data?.next;

  // The person's standing, the two things they do most, and which feed shows.
  const top = (
    <View style={styles.top}>
      {reputation.isPending ? (
        <Skeleton width={140} height={56} rounded={12} />
      ) : points !== undefined && rank ? (
        <View
          accessible
          accessibilityLabel={[
            tr("points", { count: points }),
            tr(`rank.${rank}`),
          ].join(". ")}
          style={styles.standing}
        >
          <View style={styles.figureRow}>
            <Text variant="figure" numberOfLines={1}>
              {format.number(points)}
            </Text>
            <Text variant="heading" tone="secondary">
              {tr("pointsLabel")}
            </Text>
          </View>
          <View style={styles.rankRow}>
            <RankEmblem rank={rank} size={28} />
            <Text variant="lead" tone="secondary" style={styles.rankText}>
              {next
                ? tr("toNext", {
                    points: next.pointsToGo,
                    rank: tr(`rank.${next.id}`),
                  })
                : tr("top")}
            </Text>
          </View>
        </View>
      ) : null}
      <View style={styles.pills}>
        <View style={styles.pill}>
          <PillButton
            label={t("examplePlaceTitle")}
            kind="tonal"
            compact
            icon={MapPinPlus}
            onPress={() => router.push("/contribute/place")}
            testID="contribute-place-quick"
          />
        </View>
        <View style={styles.pill}>
          <PillButton
            label={t("exampleTrafficTitle")}
            kind="tonal"
            compact
            icon={TriangleAlert}
            onPress={() => router.push("/contribute/traffic")}
            testID="contribute-traffic-quick"
          />
        </View>
      </View>
      <View style={styles.chips}>
        <Chip
          label={t("mine")}
          selected={section === "mine"}
          onPress={() => setSection("mine")}
        />
        <Chip
          label={t("inbox")}
          selected={section === "inbox"}
          count={unread}
          onPress={() => setSection("inbox")}
        />
      </View>
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      <BrandHeader
        title={section === "inbox" ? tn("title") : t("title")}
        trailing={
          <>
            {section === "inbox" && unread > 0 ? (
              <IconButton
                icon={CheckCheck}
                label={tn("markAllRead")}
                onPress={() => markRead.mutate({})}
              />
            ) : null}
            <IconButton
              icon={Plus}
              label={t("contribute")}
              onPress={() => router.push("/contribute")}
              testID="contribute-open"
            />
          </>
        }
      />
      <View style={[styles.flex, contentMargins]}>
        {section === "mine" ? (
          <MineList header={top} />
        ) : (
          <InboxList header={top} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  top: { gap: space.md, paddingTop: space.sm, paddingBottom: space.xs },
  standing: { gap: space.sm + 4 },
  figureRow: { flexDirection: "row", alignItems: "baseline", gap: space.sm },
  rankRow: { flexDirection: "row", alignItems: "center", gap: space.sm + 2 },
  rankText: { flex: 1 },
  pills: { flexDirection: "row", gap: space.sm },
  pill: { flex: 1 },
  chips: { flexDirection: "row", gap: space.sm },
  signedOut: {
    gap: space.lg,
    paddingHorizontal: space.gutter,
    paddingTop: space.md,
    paddingBottom: space.xxl,
  },
  note: { flexDirection: "row", alignItems: "center", gap: space.sm + 2 },
  noteText: { flex: 1 },
});

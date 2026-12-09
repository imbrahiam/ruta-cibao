import { router, useLocalSearchParams } from "expo-router";
import {
  CheckCheck,
  MapPinPlus,
  MessageSquareText,
  TriangleAlert,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { useMe, useMemberAction } from "@/features/auth/session";
import { InboxList } from "@/features/contributions/inbox-list";
import { MineList } from "@/features/contributions/mine-list";
import { useMarkRead, useNotices } from "@/features/contributions/notices";
import { usePendingLink } from "@/lib/deep-links";
import { BrandHeader, HeaderFilters } from "@/ui/brand-header";
import { Button, PillButton } from "@/ui/button";
import { ListRow, ListSection } from "@/ui/list";
import { IconButton } from "@/ui/surfaces";
import { Chip } from "@/ui/tags";
import { Text } from "@/ui/text";
import { space, useTheme } from "@/ui/theme";

type Section = "mine" | "inbox";

export default function ContributionsScreen() {
  const t = useTranslations("contributions");
  const tn = useTranslations("notifications");
  const { colors } = useTheme();
  const { left, right } = useSafeAreaInsets();
  const contentMargins = { marginLeft: left, marginRight: right };
  const { signedIn, isPending } = useMe();
  const asMember = useMemberAction();
  const { section: requested } = useLocalSearchParams<{ section?: string }>();
  const [section, setSection] = useState<Section>("mine");
  const notices = useNotices();
  const markRead = useMarkRead();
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
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <BrandHeader title={t("title")} />
        <ScrollView
          style={contentMargins}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.signedOut}
        >
          <Text tone="secondary">{t("signedOutBody")}</Text>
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
          <Button
            label={t("signIn")}
            block
            onPress={() => router.push("/sign-in")}
            testID="contributions-sign-in"
          />
          <Text variant="footnote" tone="secondary" align="center">
            {t("signedOutPublic")}
          </Text>
        </ScrollView>
      </View>
    );
  }

  const header = (
    <BrandHeader
      title={section === "inbox" ? tn("title") : t("title")}
      trailing={
        <>
          {section === "inbox" && unread > 0 ? (
            <IconButton
              icon={CheckCheck}
              label={tn("markAllRead")}
              variant="onBrand"
              onPress={() => markRead.mutate({})}
            />
          ) : null}
          <PillButton
            label={t("contribute")}
            kind="tonal"
            compact
            fill={false}
            onPress={() => router.push("/contribute")}
            testID="contribute-open"
          />
        </>
      }
      accessory={
        <HeaderFilters>
          <Chip
            label={t("mine")}
            onBrand
            selected={section === "mine"}
            onPress={() => setSection("mine")}
          />
          <Chip
            label={t("inbox")}
            onBrand
            selected={section === "inbox"}
            count={unread}
            onPress={() => setSection("inbox")}
          />
        </HeaderFilters>
      }
    />
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {header}
      <View style={[styles.flex, contentMargins]}>
        {section === "mine" ? (
          <MineList header={<View style={styles.top} />} />
        ) : (
          <InboxList header={<View style={styles.top} />} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  top: { height: space.sm },
  signedOut: {
    gap: space.lg,
    paddingHorizontal: space.gutter,
    paddingTop: space.md,
    paddingBottom: space.xxl,
  },
});

import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { UserRound } from "lucide-react-native";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { orpc } from "@/lib/api";
import { EdgeFadeRow } from "./edge-fade";
import { Icon } from "./icon";
import { PersonAvatar } from "./people";
import { PressableScale } from "./pressable";
import { RankEmblem } from "./reputation";
import { Text } from "./text";
import { floating, space, useTheme } from "./theme";

/** The account button's size: the same round touch target as every header button. */
const ACCOUNT_SIZE = 44;

/**
 * Your account, from every header: your face once signed in with your rank's
 * emblem on its edge, a person glyph on a floating disc before that. Opens
 * the account stack.
 */
function AccountButton() {
  const t = useTranslations("reputation");
  const { colors, scheme } = useTheme();
  const { me, signedIn } = useMe();
  const reputation = useQuery({
    ...orpc.reputation.get.queryOptions(),
    enabled: signedIn,
  });
  const rank = reputation.data?.rank;

  return (
    <PressableScale
      onPress={() => router.push("/account")}
      haptic="light"
      accessibilityRole="button"
      accessibilityLabel={t("account")}
      style={[
        styles.account,
        signedIn ? null : [floating(scheme), { backgroundColor: colors.card }],
      ]}
      testID="account-button"
    >
      {signedIn ? (
        <PersonAvatar
          name={me?.displayName}
          image={me?.image}
          size={ACCOUNT_SIZE}
        />
      ) : (
        <Icon as={UserRound} size={20} color="accentInk" strokeWidth={2.2} />
      )}
      {signedIn && rank ? (
        <View style={[styles.rank, { backgroundColor: colors.page }]}>
          <RankEmblem rank={rank} size={17} />
        </View>
      ) : null}
    </PressableScale>
  );
}

type BrandHeaderProps = {
  title: string;
  /** What you can do here (search, filters), before the account button. */
  trailing?: ReactNode;
  /** A row under the title, usually `HeaderFilters` with chips. */
  accessory?: ReactNode;
};

/**
 * A tab's own header in place of the system bar: a large title on the page
 * surface, what you can do here and your account button on its row, and the
 * tab's filters below. Pushed pages keep the system bar and its back swipe.
 */
export function BrandHeader({ title, trailing, accessory }: BrandHeaderProps) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.header,
        {
          paddingTop: insets.top + 4,
          paddingLeft: insets.left,
          paddingRight: insets.right,
          backgroundColor: colors.page,
        },
      ]}
    >
      <View style={styles.row}>
        <Text
          variant="largeTitle"
          accessibilityRole="header"
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          style={styles.title}
        >
          {title}
        </Text>
        {trailing}
        <AccountButton />
      </View>
      {accessory}
    </View>
  );
}

/** A row of filters under a header, scrolling sideways with its edges faded. */
export function HeaderFilters({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return <EdgeFadeRow color={colors.page}>{children}</EdgeFadeRow>;
}

const styles = StyleSheet.create({
  header: { gap: 12, paddingBottom: 8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: space.gutter,
  },
  title: { flex: 1 },
  account: {
    width: ACCOUNT_SIZE,
    height: ACCOUNT_SIZE,
    borderRadius: ACCOUNT_SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  rank: {
    position: "absolute",
    right: -4,
    bottom: -4,
    padding: 2,
    borderRadius: 14,
  },
});

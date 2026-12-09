import { useQuery } from "@tanstack/react-query";
import { router, useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { UserRound } from "lucide-react-native";
import type { ReactNode } from "react";
import { Platform, StyleSheet, View } from "react-native";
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
import { metrics, palettes, space, TOUCH } from "./theme";

/** The account button's size, and the row it sits in. */
const ACCOUNT_SIZE = 48;

/**
 * Your account, from every header: your face on a white ring once signed in
 * with your rank's emblem on its edge, a person outline before that. Opens
 * the account stack.
 */
export function AccountButton() {
  const t = useTranslations("reputation");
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
      style={styles.account}
      testID="account-button"
    >
      {signedIn ? (
        <PersonAvatar
          name={me?.displayName}
          image={me?.image}
          size={ACCOUNT_SIZE - 16}
        />
      ) : (
        <Icon
          as={UserRound}
          size={20}
          color={palettes.light.brand}
          strokeWidth={2.2}
        />
      )}
      {signedIn && rank ? (
        <View style={styles.rank}>
          <RankEmblem rank={rank} size={17} />
        </View>
      ) : null}
    </PressableScale>
  );
}

export type BrandHeaderProps = {
  title: string;
  /** What you can do here (search, filters), before the account button. */
  trailing?: ReactNode;
  /** A row under the title, usually `HeaderFilters` with chips on brand. */
  accessory?: ReactNode;
};

/**
 * A tab's own header in place of the system bar: a flat pine slab from the
 * top of the screen with rounded bottom corners, the title in white (one
 * line, it shrinks before it wraps), what you can do here and your account on
 * one row, and the tab's filters below. A side status bar sits outside the
 * slab. Pushed pages keep the system bar and its back swipe.
 */
export function BrandHeader({ title, trailing, accessory }: BrandHeaderProps) {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const sideStatusBar =
    Platform.OS === "ios" && Math.max(insets.left, insets.right) > TOUCH;
  return (
    <View
      style={[
        styles.slab,
        {
          paddingTop: insets.top + 4,
          marginLeft: sideStatusBar ? insets.left : 0,
          marginRight: sideStatusBar ? insets.right : 0,
          paddingLeft: sideStatusBar ? 0 : insets.left,
          paddingRight: sideStatusBar ? 0 : insets.right,
          backgroundColor: palettes.light.brand,
        },
      ]}
    >
      {focused ? <StatusBar style={sideStatusBar ? "auto" : "light"} /> : null}
      <View style={styles.row}>
        <Text
          variant="header"
          tone="onInk"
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

/** A row of filters inside a brand header, scrolling sideways with its edges faded. */
export function HeaderFilters({ children }: { children: ReactNode }) {
  return <EdgeFadeRow color={palettes.light.brand}>{children}</EdgeFadeRow>;
}

const styles = StyleSheet.create({
  slab: {
    gap: 12,
    paddingBottom: 14,
    borderBottomLeftRadius: metrics.radiusPanel,
    borderBottomRightRadius: metrics.radiusPanel,
    borderCurve: "continuous",
  },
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
    backgroundColor: palettes.light.onStatus,
  },
  rank: {
    position: "absolute",
    right: -3,
    bottom: -3,
    padding: 3,
    borderRadius: 14,
    backgroundColor: palettes.light.onStatus,
  },
});

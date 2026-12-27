import { useQuery } from "@tanstack/react-query";
import { type Href, router } from "expo-router";
import type { ReactNode } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { useNotices } from "@/features/contributions/notices";
import { orpc } from "@/lib/api";
import { EdgeFadeRow } from "./edge-fade";
import { Icon } from "./icon";
import { PersonAvatar } from "./people";
import { PressableScale } from "./pressable";
import { RankEmblem } from "./reputation";
import { ScrollEdge } from "./scroll-edge";
import { GlassGroup, GlassSurface, useGlass } from "./surfaces";
import { Text } from "./text";
import { floating, radius, space, useTheme } from "./theme";
import { useToastBottomInset } from "./toast";

/** The same round touch target as every header button; 48 beside the map's search capsule. */
type HeaderButtonSize = 44 | 48;

/** `glass` in every header and over the map; `floating` is the opaque card. */
type HeaderButtonAppearance = "floating" | "glass";

/** Declared by the notifications screen. */
const NOTIFICATIONS = "/notifications" as Href;

/**
 * A round header button's disc: a floating card, or glass over live content.
 * The press scale is skipped on glass, which answers the touch itself.
 */
function HeaderDisc({
  size,
  appearance,
  bare = false,
  onPress,
  accessibilityLabel,
  testID,
  children,
}: {
  size: number;
  appearance: HeaderButtonAppearance;
  /** No disc: the content fills the circle (an avatar). */
  bare?: boolean;
  onPress: () => void;
  accessibilityLabel: string;
  testID: string;
  children: ReactNode;
}) {
  const { colors, scheme } = useTheme();
  const glass = useGlass() && appearance === "glass" && !bare;
  const circle = {
    width: size,
    height: size,
    borderRadius: size / 2,
  } as const;
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      scaleTo={glass ? 1 : undefined}
      style={[
        styles.disc,
        circle,
        bare || glass
          ? null
          : [floating(scheme), { backgroundColor: colors.card }],
      ]}
    >
      {glass ? (
        <GlassSurface shape="circle" interactive style={[styles.disc, circle]}>
          {children}
        </GlassSurface>
      ) : (
        children
      )}
    </PressableScale>
  );
}

/**
 * Your account, from every header and the map: your face once signed in with
 * your rank's emblem on its edge, a person glyph in ink on a glass disc
 * before that (a floating card where glass is not drawn). The same control in
 * every tab's header as beside the map's search. Opens the account stack.
 */
export function AccountButton({
  size = 44,
  appearance = "glass",
}: {
  size?: HeaderButtonSize;
  appearance?: HeaderButtonAppearance;
}) {
  const t = useTranslations("reputation");
  const { colors } = useTheme();
  const { me, signedIn } = useMe();
  const reputation = useQuery({
    ...orpc.reputation.get.queryOptions(),
    enabled: signedIn,
  });
  const rank = reputation.data?.rank;

  return (
    <HeaderDisc
      size={size}
      appearance={appearance}
      bare={signedIn}
      onPress={() => router.push("/account")}
      accessibilityLabel={t("account")}
      testID="account-button"
    >
      {signedIn ? (
        <PersonAvatar name={me?.displayName} image={me?.image} size={size} />
      ) : (
        <Icon name="user" size={Math.round(size * 0.45)} color="text" />
      )}
      {signedIn && rank ? (
        <View style={[styles.rank, { backgroundColor: colors.page }]}>
          <RankEmblem rank={rank} size={14} />
        </View>
      ) : null}
    </HeaderDisc>
  );
}

/**
 * The way to the ayuntamiento's answers: a bell with the unread count on a
 * pine badge, signed in only. Opens Notificaciones. `onlyWhenUnread` hides it
 * while nothing is unread (the map's search row).
 */
export function NotificationsButton({
  size = 44,
  appearance = "glass",
  onlyWhenUnread = false,
}: {
  size?: HeaderButtonSize;
  appearance?: HeaderButtonAppearance;
  onlyWhenUnread?: boolean;
}) {
  const t = useTranslations("notifications");
  const { colors } = useTheme();
  const { signedIn } = useMe();
  const notices = useNotices();
  const unread = notices.data?.unread ?? 0;
  if (!signedIn || (onlyWhenUnread && unread === 0)) return null;
  return (
    <HeaderDisc
      size={size}
      appearance={appearance}
      onPress={() => router.push(NOTIFICATIONS)}
      accessibilityLabel={
        unread > 0 ? t("openWithCount", { count: unread }) : t("open")
      }
      testID="notifications-button"
    >
      <Icon name="bell" size={Math.round(size * 0.45)} color="text" />
      {unread > 0 ? (
        <View
          style={[
            styles.count,
            { backgroundColor: colors.accent, borderColor: colors.page },
          ]}
        >
          <Text
            variant="callout"
            weight="700"
            tabular
            maxFontSizeMultiplier={1}
            style={{ color: colors.onAccent }}
          >
            {unread > 99 ? "99+" : unread}
          </Text>
        </View>
      ) : null}
    </HeaderDisc>
  );
}

type BrandHeaderProps = {
  title: string;
  /** What you can do here (search, filters), before the account button. */
  trailing?: ReactNode;
  /** A row under the title, usually `HeaderFilters` with chips. */
  accessory?: ReactNode;
  /** The tab's content has scrolled under the header: a soft edge shows. */
  scrolled?: boolean;
};

/** The Material navigation bar under an Android tab. */
const ANDROID_TAB_BAR = 80;

/**
 * A tab's own header in place of the system bar: a large title on the page
 * surface, then on its row what you can do here (`IconButton variant="glass"`
 * at 44 with an ink glyph), the notifications bell and your account button,
 * one glass group as over the map,
 * and the tab's filters below. Pushed pages keep the system bar and its back
 * swipe.
 */
export function BrandHeader({
  title,
  trailing,
  accessory,
  scrolled = false,
}: BrandHeaderProps) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  // Toasts on a tab sit above its bar (the native bar is in the iOS inset).
  useToastBottomInset(
    insets.bottom + (Platform.OS === "android" ? ANDROID_TAB_BAR : 0),
  );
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
        <GlassGroup style={styles.controls}>
          {trailing}
          <NotificationsButton />
          <AccountButton />
        </GlassGroup>
      </View>
      {accessory}
      <ScrollEdge visible={scrolled} color={colors.page} height={32} />
    </View>
  );
}

/** A row of filters under a header, scrolling sideways with its edges faded. */
export function HeaderFilters({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return <EdgeFadeRow color={colors.page}>{children}</EdgeFadeRow>;
}

const styles = StyleSheet.create({
  /** Above the list, so the fade hanging under it paints over the content. */
  header: { gap: 12, paddingBottom: 8, zIndex: 1 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: space.gutter,
  },
  title: { flex: 1 },
  controls: { flexDirection: "row", alignItems: "center", gap: 10 },
  disc: { alignItems: "center", justifyContent: "center" },
  count: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 24,
    minHeight: 24,
    paddingHorizontal: 4,
    borderWidth: 2,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  rank: {
    position: "absolute",
    right: -2,
    bottom: -2,
    padding: 2,
    borderRadius: 14,
  },
});

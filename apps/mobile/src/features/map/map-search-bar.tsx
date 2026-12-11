import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Search, UserRound } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { orpc } from "@/lib/api";
import { Icon } from "@/ui/icon";
import { PersonAvatar } from "@/ui/people";
import { PressableScale } from "@/ui/pressable";
import { RankEmblem } from "@/ui/reputation";
import { IconButton } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { floating, radius, space, TOUCH, useTheme } from "@/ui/theme";

export function MapSearchBar() {
  const t = useTranslations("map");
  const account = useTranslations("reputation");
  const { colors, scheme } = useTheme();
  const { me, signedIn } = useMe();
  const reputation = useQuery({
    ...orpc.reputation.get.queryOptions(),
    enabled: signedIn,
  });
  const rank = reputation.data?.rank;

  return (
    <View style={styles.row}>
      <PressableScale
        onPress={() => router.push("/search")}
        accessibilityRole="button"
        accessibilityLabel={t("searchLabel")}
        containerStyle={styles.grow}
        style={[
          styles.search,
          floating(scheme),
          { backgroundColor: colors.card },
        ]}
        testID="map-search"
      >
        <Icon as={Search} size={20} color="textSecondary" />
        <Text
          variant="body"
          tone="secondary"
          numberOfLines={1}
          style={styles.grow}
        >
          {t("searchPlaceholder")}
        </Text>
      </PressableScale>
      {signedIn ? (
        <PressableScale
          onPress={() => router.push("/account")}
          haptic="light"
          accessibilityRole="button"
          accessibilityLabel={account("account")}
          testID="account-button"
        >
          <PersonAvatar name={me?.displayName} image={me?.image} size={TOUCH} />
          {rank ? (
            <View style={[styles.rank, { backgroundColor: colors.card }]}>
              <RankEmblem rank={rank} size={17} />
            </View>
          ) : null}
        </PressableScale>
      ) : (
        <IconButton
          icon={UserRound}
          label={account("account")}
          onPress={() => router.push("/account")}
          size={TOUCH}
          variant="floating"
          testID="account-button"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.gutter,
  },
  grow: { flex: 1 },
  search: {
    minHeight: 52,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  rank: {
    position: "absolute",
    right: -4,
    bottom: -4,
    padding: 2,
    borderRadius: radius.pill,
  },
});

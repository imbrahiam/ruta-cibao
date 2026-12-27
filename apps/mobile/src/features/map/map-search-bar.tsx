import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { AccountButton, NotificationsButton } from "@/ui/brand-header";
import { Icon } from "@/ui/icon";
import { PressableScale } from "@/ui/pressable";
import { GlassGroup, GlassSurface, ON_MAP, useGlass } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { CONTROL_CAP, space, useLargeText } from "@/ui/theme";

/** The search capsule and the round buttons beside it share one height. */
export const SEARCH_ROW_HEIGHT = 48;
const RIM = 1.5;

/**
 * The map's functional layer: the search capsule, the bell while something is
 * unread, and your account, in Liquid Glass that takes its tint from the map
 * (opaque floating cards where glass is not drawn).
 */
export function MapSearchBar() {
  const t = useTranslations("map");
  const glass = useGlass();
  const large = useLargeText();
  const { signedIn } = useMe();

  return (
    // Each piece keeps its own glass: with the container's default spacing
    // the capsule and the bell, 8 pt apart, melted into one shape (the
    // capsule seemed to touch the bell) and smeared a pin under the bell
    // across both.
    <GlassGroup spacing={0} style={styles.row}>
      <PressableScale
        onPress={() => router.push("/search")}
        accessibilityRole="button"
        accessibilityLabel={t("searchLabel")}
        accessibilityHint={t("searchHint")}
        containerStyle={styles.grow}
        // Interactive glass answers the touch itself.
        scaleTo={glass ? 1 : undefined}
        testID="map-search"
      >
        <GlassSurface shape="capsule" interactive style={styles.search}>
          <Icon name="search" size={20} color="textSecondary" />
          {/* Large text leaves room for one word, never "Buscar lug…". */}
          <Text
            variant="lead"
            tone="secondary"
            numberOfLines={1}
            maxFontSizeMultiplier={CONTROL_CAP}
            style={styles.grow}
          >
            {t(large ? "searchShort" : "searchPlaceholder")}
          </Text>
        </GlassSurface>
      </PressableScale>
      <NotificationsButton
        size={SEARCH_ROW_HEIGHT}
        appearance="glass"
        onlyWhenUnread
      />
      <View>
        {/* A face over a live map keeps a white rim, so it never melts into the tiles. */}
        {signedIn ? <View style={styles.rim} pointerEvents="none" /> : null}
        <AccountButton size={SEARCH_ROW_HEIGHT} appearance="glass" />
      </View>
    </GlassGroup>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: space.gutter,
  },
  grow: { flex: 1 },
  search: {
    minHeight: SEARCH_ROW_HEIGHT,
    paddingHorizontal: space.md,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  rim: {
    position: "absolute",
    top: -RIM,
    left: -RIM,
    width: SEARCH_ROW_HEIGHT + 2 * RIM,
    height: SEARCH_ROW_HEIGHT + 2 * RIM,
    borderRadius: SEARCH_ROW_HEIGHT / 2 + RIM,
    backgroundColor: ON_MAP.rim,
  },
});

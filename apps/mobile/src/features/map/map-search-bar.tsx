import { router } from "expo-router";
import { Search } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { Icon } from "@/ui/icon";
import { PressableScale } from "@/ui/pressable";
import { Text } from "@/ui/text";
import { palettes, radius, space } from "@/ui/theme";

export function MapSearchBar() {
  const t = useTranslations("map");
  const colors = palettes.light;
  return (
    <PressableScale
      onPress={() => router.push("/search")}
      accessibilityRole="button"
      accessibilityLabel={t("searchLabel")}
      style={[styles.search, { backgroundColor: colors.card }]}
      testID="map-search"
    >
      <Text
        numberOfLines={1}
        style={[styles.text, { color: colors.textSecondary }]}
      >
        {t("searchPlaceholder")}
      </Text>
      <View style={[styles.glyph, { backgroundColor: colors.brand }]}>
        <Icon as={Search} size={18} color={colors.onStatus} />
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  search: {
    minHeight: 48,
    marginHorizontal: space.gutter,
    borderRadius: radius.pill,
    paddingStart: space.md,
    paddingEnd: space.xs,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  text: { flex: 1 },
  glyph: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
});

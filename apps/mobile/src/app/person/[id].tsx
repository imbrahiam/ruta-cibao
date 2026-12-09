import { useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { PersonAvatar } from "@/ui/people";
import { SheetHeader } from "@/ui/sheet-header";
import { Text } from "@/ui/text";
import { space, useTheme } from "@/ui/theme";

/**
 * Someone who wrote something, as far as anyone else may see them: their photo
 * and the name they chose, nothing more. Opened from an author's avatar or name
 * with `router.push({ pathname: "/person/[id]", params: { id, name, image } })`;
 * the API never hands out account ids, so the face and name travel in the
 * params and `id` only keeps one sheet per author.
 */
export default function PersonSheet() {
  const t = useTranslations("account");
  const { colors } = useTheme();
  const params = useLocalSearchParams<{
    id: string;
    name?: string;
    image?: string;
  }>();
  const name = params.name?.trim() ?? "";

  return (
    <View style={[styles.sheet, { backgroundColor: colors.grouped }]}>
      <SheetHeader title={t("profile")} />
      {name ? (
        <View style={styles.person} accessible accessibilityLabel={name}>
          <PersonAvatar name={name} image={params.image || null} size={64} />
          <Text variant="title" style={styles.name}>
            {name}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    padding: space.gutter,
    paddingTop: space.lg,
    paddingBottom: space.xl,
    gap: space.lg,
  },
  person: { flexDirection: "row", alignItems: "center", gap: space.md },
  name: { flexShrink: 1 },
});

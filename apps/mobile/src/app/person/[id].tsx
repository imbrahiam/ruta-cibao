import { useLocalSearchParams } from "expo-router";
import { UserRound } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { PersonAvatar } from "@/ui/people";
import { SheetBar } from "@/ui/sheet-header";
import { StateView } from "@/ui/states";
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
    <View style={[styles.sheet, { backgroundColor: colors.page }]}>
      <View style={styles.bar}>
        <SheetBar title={t("profile")} />
      </View>
      {name ? (
        <View style={styles.person} accessible accessibilityLabel={name}>
          <PersonAvatar name={name} image={params.image || null} size={76} />
          <Text variant="headline" style={styles.name}>
            {name}
          </Text>
        </View>
      ) : (
        <StateView icon={UserRound} title={t("profileUnavailable")} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    padding: space.gutter,
    paddingBottom: space.xl,
    gap: space.lg,
  },
  bar: { marginHorizontal: -space.gutter },
  person: { alignItems: "flex-start", gap: space.md },
  name: { flexShrink: 1 },
});

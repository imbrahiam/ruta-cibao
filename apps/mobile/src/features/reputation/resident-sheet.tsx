import { BadgeCheck } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { useHomeTownName } from "@/features/account/use-home-town";
import { Icon } from "@/ui/icon";
import { SheetHeader } from "@/ui/sheet-header";
import { Text } from "@/ui/text";
import { space, useTheme } from "@/ui/theme";

/** What the resident seal beside a name means, asked by tapping it. */
export function ResidentSheet() {
  const { colors } = useTheme();
  const t = useTranslations("reputation");
  const ta = useTranslations("account");
  const place = useHomeTownName();
  return (
    <View style={[styles.sheet, { backgroundColor: colors.grouped }]}>
      <SheetHeader title={ta("residentVerified")} />
      <View style={styles.body}>
        <Icon as={BadgeCheck} size={56} strokeWidth={1.5} color="accent" />
        <Text tone="secondary" align="center" style={styles.text}>
          {place ? t("residentBody", { place }) : t("residentBodyNoPlace")}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    padding: space.gutter,
    paddingTop: space.lg,
    paddingBottom: space.xl,
    gap: space.md,
  },
  body: { alignItems: "center", gap: space.md },
  text: { paddingHorizontal: space.md },
});

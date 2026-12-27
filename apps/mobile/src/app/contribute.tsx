import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { useMemberAction } from "@/features/auth/session";
import { ContributeOptions } from "@/features/contributions/contribute-options";
import { SheetHeader } from "@/ui/sheet-header";
import { space, useTheme } from "@/ui/theme";

/**
 * Every way to contribute, one card each. The chosen form replaces this sheet,
 * so it rises only after the sheet has left (never a dismissal and a
 * presentation on the same tick).
 */
export default function ContributeSheet() {
  const t = useTranslations("contribute");
  const { colors } = useTheme();
  const asMember = useMemberAction();
  return (
    <View style={[styles.sheet, { backgroundColor: colors.background }]}>
      <SheetHeader title={t("title")} lede={t("lede")} />
      <View style={styles.options}>
        <ContributeOptions
          idPrefix="contribute"
          // Signed out, sign-in comes first and the chosen form follows it.
          onPick={(href) => asMember(() => router.replace(href))}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    padding: space.gutter,
    paddingTop: space.lg,
    paddingBottom: space.xxl,
  },
  options: { marginTop: space.lg },
});

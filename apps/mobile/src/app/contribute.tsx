import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { useMemberAction } from "@/features/auth/session";
import { CONTRIBUTE_OPTIONS, KIND_TONE } from "@/features/contributions/status";
import { Icon } from "@/ui/icon";
import { PressableScale } from "@/ui/pressable";
import { SheetHeader } from "@/ui/sheet-header";
import { Text } from "@/ui/text";
import { badgeColors, radius, space, useTheme } from "@/ui/theme";

/**
 * Every way to contribute, one card each. The chosen form replaces this sheet,
 * so it rises only after the sheet has left (never a dismissal and a
 * presentation on the same tick).
 */
export default function ContributeSheet() {
  const t = useTranslations("contribute");
  const tc = useTranslations("contributions");
  const { colors, scheme } = useTheme();
  const asMember = useMemberAction();
  return (
    <View style={[styles.sheet, { backgroundColor: colors.background }]}>
      <SheetHeader title={t("title")} lede={t("lede")} />
      <View style={styles.options}>
        {CONTRIBUTE_OPTIONS.map((option) => {
          const look = badgeColors(KIND_TONE[option.key], scheme);
          return (
            <PressableScale
              key={option.key}
              testID={`contribute-${option.key}`}
              onPress={() =>
                // Signed out, sign-in comes first and the chosen form follows it.
                asMember(() => router.replace(option.href))
              }
              haptic="light"
              scaleTo={0.98}
              accessibilityRole="button"
              accessibilityLabel={`${tc(option.title)}. ${tc(option.body)}`}
              style={[styles.option, { backgroundColor: colors.paper2 }]}
            >
              <View style={[styles.tile, { backgroundColor: look.wash }]}>
                <Icon name={option.icon} size={30} color={look.ink} />
              </View>
              <View style={styles.text}>
                <Text variant="heading">{tc(option.title)}</Text>
                <Text variant="callout" tone="secondary">
                  {tc(option.body)}
                </Text>
              </View>
            </PressableScale>
          );
        })}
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
  options: { gap: space.sm + 4, marginTop: space.lg },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: 96,
    padding: space.md,
    borderRadius: radius.card,
    borderCurve: "continuous",
  },
  tile: {
    width: 64,
    height: 64,
    borderRadius: 20,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flex: 1, gap: 2 },
});

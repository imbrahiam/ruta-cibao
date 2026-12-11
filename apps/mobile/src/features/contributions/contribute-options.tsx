import type { Href } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { Icon } from "@/ui/icon";
import { RowGroup } from "@/ui/list";
import { PressableScale } from "@/ui/pressable";
import { Text } from "@/ui/text";
import { badgeColors, space, useTheme } from "@/ui/theme";
import { CONTRIBUTE_OPTIONS, KIND_TONE } from "./status";

const TILE = 44;

/**
 * The three ways to contribute as one card of rows: the contribute sheet and
 * the Aportes page draw the same options. `idPrefix` keeps their test ids
 * apart (`contribute-place` in the sheet, `contributions-place` on the page).
 */
export function ContributeOptions({
  idPrefix,
  onPick,
}: {
  idPrefix: "contribute" | "contributions";
  onPick: (href: Href) => void;
}) {
  const t = useTranslations("contributions");
  const { colors, scheme } = useTheme();
  return (
    <RowGroup>
      {CONTRIBUTE_OPTIONS.map((option) => {
        const look = badgeColors(KIND_TONE[option.key], scheme);
        return (
          <PressableScale
            key={option.key}
            testID={`${idPrefix}-${option.key}`}
            onPress={() => onPick(option.href)}
            haptic="light"
            scaleTo={0.98}
            accessibilityRole="button"
            accessibilityLabel={`${t(option.title)}. ${t(option.body)}`}
            style={styles.row}
          >
            <View style={[styles.tile, { backgroundColor: look.wash }]}>
              <Icon
                name={option.icon}
                size={22}
                color={look.ink}
                weight="semibold"
              />
            </View>
            <View style={styles.text}>
              <Text variant="bodyStrong" numberOfLines={1}>
                {t(option.title)}
              </Text>
              <Text variant="callout" tone="secondary" numberOfLines={2}>
                {t(option.body)}
              </Text>
            </View>
            <Icon name="chevronRight" size={18} color={colors.textTertiary} />
          </PressableScale>
        );
      })}
    </RowGroup>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 68,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: space.md,
    paddingVertical: 12,
  },
  tile: {
    width: TILE,
    height: TILE,
    borderRadius: 14,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flex: 1, gap: 2 },
});

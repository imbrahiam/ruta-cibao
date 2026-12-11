import { router } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { NavButton } from "./surfaces";
import { Text } from "./text";
import { space } from "./theme";

/**
 * The top of every sheet: a title, an optional line under it, and the one
 * close button (`NavButton`, a 44 glass circle) in the same place as the map
 * sheet's. One component so the
 * layers sheet, the contribute chooser and the report sheet cannot drift.
 */
export function SheetHeader({
  title,
  lede,
  onClose = () => router.back(),
  leading,
}: {
  title: string;
  lede?: string;
  onClose?: () => void;
  /** A badge or icon drawn before the title (e.g. a category disc). */
  leading?: ReactNode;
}) {
  const tc = useTranslations("common");
  return (
    <View style={styles.row}>
      {leading}
      <View style={styles.text}>
        <Text variant="sheetTitle" accessibilityRole="header" numberOfLines={2}>
          {title}
        </Text>
        {lede ? (
          <Text variant="label" weight="400" tone="secondary">
            {lede}
          </Text>
        ) : null}
      </View>
      <NavButton icon="close" label={tc("close")} onPress={onClose} />
    </View>
  );
}

/**
 * A sheet or pushed form's top row: a centred title with the way out at the
 * trailing edge. When the sheet has its own main action (send a reply), that
 * takes the trailing edge and the way out moves to the leading one, as in the
 * system's compose sheets.
 */
export function SheetBar({
  title,
  onClose = () => router.back(),
  action,
}: {
  title: string;
  onClose?: () => void;
  action?: ReactNode;
}) {
  const tc = useTranslations("common");
  const close = (
    <NavButton icon="close" label={tc("close")} onPress={onClose} />
  );
  return (
    <View style={styles.bar}>
      <Text
        variant="bodyStrong"
        accessibilityRole="header"
        numberOfLines={1}
        style={styles.barTitle}
      >
        {title}
      </Text>
      <View style={styles.barRow} pointerEvents="box-none">
        {action ? close : <View />}
        {action ?? close}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    justifyContent: "center",
    paddingHorizontal: space.gutter,
    paddingVertical: 10,
    minHeight: 64,
  },
  barTitle: { textAlign: "center", marginHorizontal: 56 },
  barRow: {
    ...StyleSheet.absoluteFill,
    paddingHorizontal: space.gutter,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  row: { flexDirection: "row", alignItems: "flex-start", gap: space.md - 4 },
  text: { flex: 1, gap: 4 },
});

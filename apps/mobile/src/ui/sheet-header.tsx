import { router } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { ScrollEdge } from "./scroll-edge";
import { NavButton } from "./surfaces";
import { Text } from "./text";
import { space, useLargeText, useTheme } from "./theme";

/**
 * The top row of every sheet and full-screen form, in points: its way out (a
 * 44 `NavButton`) is centred in it, so every close and back sits at one
 * height under the sheet's top edge. `SheetBar` and `FormStep` are this tall;
 * a header that lays itself out (`SheetHeader`, Gestión's title) starts
 * `SHEET_ROW_INSET` down so its button lands on the same line.
 */
export const SHEET_ROW = 60;
/** Above a 44 pt `NavButton` centred in `SHEET_ROW`. */
export const SHEET_ROW_INSET = (SHEET_ROW - 44) / 2;

/**
 * The top of every sheet: a title, an optional line under it, and the one
 * close button (`NavButton`, a 44 glass circle) in the same place as the map
 * sheet's. One component so the
 * layers sheet, the contribute chooser and the report sheet cannot drift.
 * Once the body has `scrolled`, a fade hangs under it; the screen reader's
 * escape gesture closes the sheet.
 */
export function SheetHeader({
  title,
  lede,
  onClose = () => router.back(),
  leading,
  trailing,
  scrolled = false,
  edgeColor,
}: {
  title: string;
  lede?: string;
  onClose?: () => void;
  /** A badge or icon drawn before the title (e.g. a category disc). */
  leading?: ReactNode;
  /** An action drawn before the close button (a "…" menu). */
  trailing?: ReactNode;
  /** The body under the header has scrolled: draw the fade. */
  scrolled?: boolean;
  /** The sheet's surface, which the fade starts from (white sheet by default). */
  edgeColor?: string;
}) {
  const tc = useTranslations("common");
  const { colors } = useTheme();
  const largeText = useLargeText();
  // Large text keeps the title its width: the actions drop to a row under it,
  // only the way out stays beside it.
  const below = largeText && trailing;
  return (
    <View
      style={[styles.head, scrolled && styles.raised]}
      onAccessibilityEscape={onClose}
    >
      <View style={styles.row}>
        {leading}
        <View style={styles.text}>
          <Text
            variant="sheetTitle"
            accessibilityRole="header"
            numberOfLines={largeText ? 4 : 3}
          >
            {title}
          </Text>
          {lede ? (
            <Text variant="callout" tone="secondary">
              {lede}
            </Text>
          ) : null}
        </View>
        {below ? null : trailing}
        <NavButton
          icon="close"
          label={tc("close")}
          onPress={onClose}
          testID="sheet-close"
        />
      </View>
      {below ? <View style={styles.actions}>{trailing}</View> : null}
      <ScrollEdge visible={scrolled} color={edgeColor ?? colors.background} />
    </View>
  );
}

/**
 * A sheet or pushed form's top row: a centred title with the way out at the
 * trailing edge. When the sheet has its own main action (send a reply), that
 * takes the trailing edge and the way out moves to the leading one, as in the
 * system's compose sheets. Once the body has `scrolled`, a fade hangs under
 * it; the screen reader's escape gesture closes the sheet.
 */
export function SheetBar({
  title,
  onClose = () => router.back(),
  onBack,
  action,
  scrolled = false,
  edgeColor,
}: {
  title: string;
  onClose?: () => void;
  /**
   * A page pushed inside a sheet's flow: the round back chevron leads, and
   * the close (`onClose`) leaves the whole flow from the trailing edge.
   */
  onBack?: () => void;
  action?: ReactNode;
  /** The body under the bar has scrolled: draw the fade. */
  scrolled?: boolean;
  /** The surface under the bar, which the fade starts from (white sheet by default). */
  edgeColor?: string;
}) {
  const tc = useTranslations("common");
  const { colors } = useTheme();
  const close = (
    <NavButton icon="close" label={tc("close")} onPress={onClose} />
  );
  return (
    <View
      style={[styles.bar, scrolled && styles.raised]}
      onAccessibilityEscape={onBack ?? onClose}
    >
      <Text
        variant="bodyStrong"
        accessibilityRole="header"
        numberOfLines={1}
        style={styles.barTitle}
      >
        {title}
      </Text>
      <View style={styles.barRow} pointerEvents="box-none">
        {onBack ? (
          <NavButton icon="chevronLeft" label={tc("back")} onPress={onBack} />
        ) : action ? (
          close
        ) : (
          <View />
        )}
        {action && onBack ? (
          <View style={styles.actions}>
            {action}
            {close}
          </View>
        ) : (
          (action ?? close)
        )}
      </View>
      <ScrollEdge visible={scrolled} color={edgeColor ?? colors.background} />
    </View>
  );
}

/**
 * What a form sheet holds under its header: the scroll view and its action
 * bar, in a view of their own. iOS form sheets (react-native-screens) look for
 * a scroll view among the sheet's top views and, unless it sits right after a
 * lone header, stretch it over the whole sheet from its top edge: the body
 * then covered the header, and its close took no taps (Invitar). Inside this
 * view the scroll view is not found and keeps the place the layout gives it.
 */
export function SheetBody({ children }: { children: ReactNode }) {
  return (
    <View collapsable={false} style={styles.body}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1 },
  bar: {
    justifyContent: "center",
    paddingHorizontal: space.gutter,
    minHeight: SHEET_ROW,
  },
  barTitle: { textAlign: "center", marginHorizontal: 56 },
  barRow: {
    ...StyleSheet.absoluteFill,
    paddingHorizontal: space.gutter,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  head: { gap: space.sm },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  text: { flex: 1, gap: space.xs },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: space.sm },
  /** Above the scrolling body, so the fade hanging under it shows. */
  raised: { zIndex: 1 },
});

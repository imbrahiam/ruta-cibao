import { StyleSheet, View } from "react-native";
import { categoryIcon, Icon, type IconName } from "./icon";
import { badgeColors, pinTone, useTheme } from "./theme";

const HEX = /^#[0-9a-f]{6}$/i;

/**
 * A category's glyph in its own tone on a soft wash of that tone: one
 * component for chips, rows, tiles and shelf titles, so a kind looks the same
 * everywhere. The admin's colour folds onto the nearest pin tone (`pinTone`)
 * so it matches the map pin. Without a colour it is a neutral tile.
 *
 * - `inverse`: solid tone with a white glyph, for the thing that is selected.
 * - `onBrand`: a white tile, for the green header where a wash disappears.
 */
export function CategoryBadge({
  icon,
  glyph: glyphName,
  color,
  size = 40,
  inverse = false,
  onBrand = false,
}: {
  icon: string | null | undefined;
  /** An app glyph, for a tile that is not a catalogue category (a review queue). */
  glyph?: IconName;
  color?: string | null;
  size?: number;
  inverse?: boolean;
  onBrand?: boolean;
}) {
  const { colors, scheme } = useTheme();
  const tone = color && HEX.test(color) ? pinTone(color) : null;
  const look = tone ? badgeColors(tone, onBrand ? "light" : scheme) : null;
  const background = onBrand
    ? "rgba(255, 255, 255, 0.94)"
    : inverse
      ? (tone ?? colors.accent)
      : (look?.wash ?? colors.paper3);
  const glyph = inverse
    ? colors.onStatus
    : onBrand
      ? (tone ?? colors.accent)
      : (look?.ink ?? colors.textSecondary);
  return (
    <View
      style={[
        styles.badge,
        {
          width: size,
          height: size,
          borderRadius: size * 0.3,
          backgroundColor: background,
        },
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Icon
        name={glyphName ?? categoryIcon(icon)}
        size={Math.round(size * 0.52)}
        color={glyph}
        weight="semibold"
      />
    </View>
  );
}

/**
 * A glyph on a round soft disc: the leading tile of a list row. Quiet by
 * default; `tint="brand"` is the soft green for rows that are the app's own;
 * a hex `tint` is a category's own colour with a white glyph, as on its pin.
 * Pass `tone` instead to wash the disc with a category colour.
 */
export function GlyphDisc({
  icon,
  size = 40,
  tint = "neutral",
  tone,
}: {
  icon: IconName;
  size?: number;
  tint?: "neutral" | "brand" | (string & {});
  tone?: string | null;
}) {
  const { colors, scheme } = useTheme();
  const solid = tint !== "neutral" && tint !== "brand";
  const kind =
    tone && HEX.test(tone) ? badgeColors(pinTone(tone), scheme) : null;
  const fill = solid
    ? tint
    : (kind?.wash ?? (tint === "brand" ? colors.brandSoft : colors.paper2));
  const ink = solid
    ? colors.onStatus
    : (kind?.ink ?? (tint === "brand" ? colors.brandDeep : colors.text));
  return (
    <View
      style={[
        styles.badge,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: fill,
        },
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Icon name={icon} size={Math.round(size * 0.44)} color={ink} />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignItems: "center", justifyContent: "center" },
});

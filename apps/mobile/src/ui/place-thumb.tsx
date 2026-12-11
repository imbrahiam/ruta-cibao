import { type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import { CategoryBadge } from "./category-badge";
import { useCoverPhoto } from "./cover-photo";
import { categoryIcon, Icon } from "./icon";
import { badgeColors, pinTone, useTheme } from "./theme";

/**
 * A place's picture: its own photo, or Google's for places that exist there,
 * or, failing both, its category. Small sizes fall back to the round badge;
 * large tiles to a wash of the category colour with its glyph, so a card
 * without a photo still reads as a card, not a giant icon.
 */
export function PlaceThumb({
  thumbnailUrl,
  icon,
  color,
  size = 40,
  style,
}: {
  thumbnailUrl?: string | null;
  source?: "app" | "google" | null;
  icon: string | null | undefined;
  color?: string | null;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, scheme } = useTheme();
  const photo = useCoverPhoto(thumbnailUrl);
  const tile = size > 64;
  const look =
    color && /^#[0-9a-f]{6}$/i.test(color)
      ? badgeColors(pinTone(color), scheme)
      : null;
  return (
    <View
      style={[
        styles.frame,
        { width: size, height: size, borderRadius: Math.min(16, size / 4) },
        !photo && tile
          ? { backgroundColor: look?.wash ?? colors.paper3 }
          : null,
        style,
      ]}
    >
      {photo ??
        (tile ? (
          <Icon
            name={categoryIcon(icon)}
            size={Math.round(size * 0.28)}
            color={look?.ink ?? colors.textSecondary}
          />
        ) : (
          <CategoryBadge icon={icon} color={color} size={size} />
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: "hidden", alignItems: "center", justifyContent: "center" },
});

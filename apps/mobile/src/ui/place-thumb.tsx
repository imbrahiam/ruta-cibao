import { type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import { PhotoFallback, useCoverPhoto } from "./cover-photo";
import { categoryIcon } from "./icon";

/**
 * A place's picture: its own photo, or Google's for places that exist there,
 * shimmering while it loads, or, failing both, its category's symbol on a
 * quiet neutral surface, at every size.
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
  const photo = useCoverPhoto(thumbnailUrl, { shimmer: true });
  return (
    <View
      style={[
        styles.frame,
        { width: size, height: size, borderRadius: Math.min(16, size / 4) },
        style,
      ]}
    >
      {photo ?? (
        <PhotoFallback
          icon={categoryIcon(icon)}
          color={color}
          glyph={Math.round(size * (size > 64 ? 0.28 : 0.5))}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: "hidden", alignItems: "center", justifyContent: "center" },
});

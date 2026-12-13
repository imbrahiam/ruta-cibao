import { type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import { ModelSlot } from "./category-model";
import { useCoverPhoto } from "./cover-photo";

/**
 * A place's picture: its own photo, or Google's for places that exist there,
 * or, failing both, its kind's model on the kind's soft wash, at every size,
 * so a row or a card without a photo still shows a picture.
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
  const photo = useCoverPhoto(thumbnailUrl);
  return (
    <View
      style={[
        styles.frame,
        { width: size, height: size, borderRadius: Math.min(16, size / 4) },
        style,
      ]}
    >
      {photo ?? (
        <ModelSlot
          icon={icon}
          color={color}
          portion={size > 64 ? 0.56 : 0.72}
          glyph={Math.round(size * (size > 64 ? 0.28 : 0.52))}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: "hidden", alignItems: "center", justifyContent: "center" },
});

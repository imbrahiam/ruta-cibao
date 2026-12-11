import { Image } from "expo-image";
import { ScrollView, StyleSheet, useWindowDimensions } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { API_ORIGIN } from "@/lib/config";
import { PressableScale } from "@/ui/pressable";
import { metrics, radius, space, useTheme } from "@/ui/theme";

const HEIGHT = 240;
const GAP = space.sm;

type Photo = { url: string; alt: string | null };

/**
 * A case's photos side by side: one fills the width, two share it, more
 * scroll sideways. Each opens the full-screen viewer at its own place.
 */
export function ConsultationPhotos({
  photos,
  onOpen,
}: {
  photos: ReadonlyArray<Photo>;
  onOpen: (urls: string[], at: number) => void;
}) {
  const t = useTranslations("place");
  const { colors } = useTheme();
  const { width: screen } = useWindowDimensions();
  const { left, right } = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const inner = Math.max(1, Math.min(metrics.readable, screen - left - right));
  const gutter = Math.max(0, (screen - left - right - inner) / 2);
  const width = Math.max(
    1,
    photos.length === 1
      ? inner
      : photos.length === 2
        ? (inner - GAP) / 2
        : Math.min(inner, HEIGHT * 1.25),
  );
  const urls = photos.map((photo) => photo.url);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      scrollEnabled={photos.length > 2}
      alwaysBounceHorizontal={false}
      contentContainerStyle={[
        styles.row,
        { paddingLeft: left + gutter, paddingRight: right + gutter },
      ]}
    >
      {photos.map((photo, at) => (
        <PressableScale
          key={photo.url}
          onPress={() => onOpen(urls, at)}
          scaleTo={0.985}
          accessibilityRole="imagebutton"
          accessibilityLabel={photo.alt ?? t("photoOpen")}
          style={[styles.photo, { width, backgroundColor: colors.paper3 }]}
        >
          <Image
            source={new URL(photo.url, `${API_ORIGIN}/`).href}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            recyclingKey={photo.url}
            transition={reduced ? 0 : 150}
            accessible={false}
          />
        </PressableScale>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: GAP },
  photo: {
    height: HEIGHT,
    borderRadius: radius.card,
    borderCurve: "continuous",
    overflow: "hidden",
  },
});

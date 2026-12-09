import { Image } from "expo-image";
import { ScrollView, StyleSheet, useWindowDimensions } from "react-native";
import { useTranslations } from "use-intl";
import { API_ORIGIN } from "@/lib/config";
import { PressableScale } from "@/ui/pressable";
import { space, useTheme } from "@/ui/theme";

const HEIGHT = 240;
const GAP = 8;
const CORNER = 18;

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
  const inner = screen - space.gutter * 2;
  const width =
    photos.length === 1
      ? inner
      : photos.length === 2
        ? (inner - GAP) / 2
        : HEIGHT * 1.25;
  const urls = photos.map((photo) => photo.url);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      scrollEnabled={photos.length > 2}
      alwaysBounceHorizontal={false}
      contentContainerStyle={styles.row}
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
            transition={150}
            accessible={false}
          />
        </PressableScale>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: GAP, paddingHorizontal: space.gutter },
  photo: {
    height: HEIGHT,
    borderRadius: CORNER,
    borderCurve: "continuous",
    overflow: "hidden",
  },
});

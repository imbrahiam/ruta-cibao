import { Image } from "expo-image";
import { useState } from "react";
import { FlatList, StyleSheet, useWindowDimensions, View } from "react-native";
import MapView from "react-native-maps";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { basemapProps } from "@/features/map/basemap";
import type { PlaceFeature } from "@/features/map/data";
import { PlacePin, pinAnchor, placePinSize } from "@/features/map/markers";
import { ViewMarker } from "@/features/map/view-marker";
import { API_ORIGIN } from "@/lib/config";
import { mediaUrl } from "@/lib/ids";
import { categoryIcon, Icon } from "@/ui/icon";
import { usePhotoViewer } from "@/ui/photo-viewer";
import { PressableScale } from "@/ui/pressable";
import { Skeleton } from "@/ui/states";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";
import type { PlaceInfo } from "./place-data";

export const PLACE_HERO_HEIGHT = 340;
const MEDIA_HEIGHT = 150;

const imageUri = (url: string) => mediaUrl(url, API_ORIGIN);

type Place = NonNullable<PlaceInfo>;
type PanelPhotoProps = {
  place: PlaceInfo;
  feature: PlaceFeature;
  point: Place["location"];
  loading: boolean;
};

export function PlacePhotos(props: { place: Place } | PanelPhotoProps) {
  const { place } = props;
  const thumbnail =
    place && "thumbnailUrl" in place && place.thumbnailUrl
      ? imageUri(place.thumbnailUrl)
      : null;
  return "feature" in props ? (
    <PanelPhotos {...props} thumbnail={thumbnail} />
  ) : (
    <Hero place={props.place} thumbnail={thumbnail} />
  );
}

function Hero({
  place,
  thumbnail,
}: {
  place: Place;
  thumbnail: string | null;
}) {
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const width = window.width - insets.left - insets.right;
  const reduced = useReducedMotion();
  const { colors, scheme } = useTheme();
  const t = useTranslations("place");
  const [page, setPage] = useState(0);
  const [failedThumbnail, setFailedThumbnail] = useState<string | null>(null);
  const { icon, color } = place.category;
  const photos = [
    ...new Set(
      [place.imageUrl, ...place.photos].filter((url): url is string =>
        Boolean(url),
      ),
    ),
  ].map(imageUri);
  const heroImage = {
    contentFit: "cover",
    transition: reduced ? 0 : 200,
    style: { width, height: PLACE_HERO_HEIGHT, backgroundColor: colors.fill },
    accessibilityIgnoresInvertColors: true,
  } as const;

  if (photos.length === 0 && thumbnail && failedThumbnail !== thumbnail) {
    return (
      <View style={styles.hero}>
        <Image
          source={thumbnail}
          recyclingKey={thumbnail}
          {...heroImage}
          onError={() => setFailedThumbnail(thumbnail)}
        />
        {"thumbnailSource" in place && place.thumbnailSource === "google" ? (
          <View style={styles.heroCredit}>
            <PlacePhotoCredit attribution={place.thumbnailAttribution} hero />
          </View>
        ) : null}
      </View>
    );
  }

  if (photos.length === 0) {
    return (
      <View
        style={[
          styles.hero,
          styles.heroEmpty,
          {
            backgroundColor: `${color}${scheme === "dark" ? "40" : "26"}`,
          },
        ]}
      >
        <View
          style={[
            styles.heroIcon,
            { backgroundColor: color, borderColor: colors.background },
          ]}
        >
          <Icon
            as={categoryIcon(icon)}
            size={40}
            color={colors.onStatus}
            strokeWidth={2}
          />
        </View>
        <Text variant="footnote" tone="secondary">
          {t("noPhotos")}
        </Text>
      </View>
    );
  }
  return (
    <View style={styles.hero}>
      <FlatList
        data={photos}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(url) => url}
        onMomentumScrollEnd={(event) =>
          setPage(Math.round(event.nativeEvent.contentOffset.x / width))
        }
        renderItem={({ item }) => <Image source={item} {...heroImage} />}
      />
      {photos.length > 1 ? (
        <View style={styles.pager}>
          <Text variant="caption" weight="600" style={styles.pagerText} tabular>
            {page + 1} / {photos.length}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function PanelPhotos({
  feature,
  place,
  point,
  thumbnail,
  loading,
}: PanelPhotoProps & { thumbnail: string | null }) {
  const t = useTranslations("place");
  const { colors, scheme } = useTheme();
  const [failed, setFailed] = useState<string[]>([]);
  const [loaded, setLoaded] = useState<string | null>(null);
  const gallery = usePhotoViewer();
  const item = feature.properties;
  const image = place?.imageUrl;
  const candidates = Array.from(
    new Set(
      [
        thumbnail,
        ...(place?.photos ?? []),
        item.thumbnailUrl ?? item.thumb,
        image && /^(\/|https?:\/\/)/.test(image) ? image : null,
      ]
        .filter((url): url is string => Boolean(url))
        .map(imageUri),
    ),
  ).filter((url) => !failed.includes(url));
  const first = candidates[0];
  const attribution =
    place &&
    "thumbnailSource" in place &&
    place.thumbnailUrl &&
    first === thumbnail
      ? place.thumbnailSource === "google"
        ? (place.thumbnailAttribution ?? null)
        : undefined
      : item.thumbnailSource === "google" &&
          item.thumbnailUrl &&
          first === imageUri(item.thumbnailUrl)
        ? null
        : undefined;
  if (first) {
    return (
      <View>
        <PressableScale
          onPress={() => gallery.open(candidates)}
          disabled={loaded !== first}
          style={styles.media}
          accessibilityRole="button"
          accessibilityLabel={t("photoOpen")}
        >
          {loaded !== first ? (
            <Skeleton height={MEDIA_HEIGHT} rounded={0} />
          ) : null}
          <Image
            key={first}
            source={first}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            onLoad={() => setLoaded(first)}
            onError={() => setFailed((urls) => [...urls, first])}
          />
        </PressableScale>
        {loaded === first && attribution !== undefined ? (
          <PlacePhotoCredit attribution={attribution} />
        ) : null}
        {gallery.viewer}
      </View>
    );
  }
  if (loading) return <Skeleton height={MEDIA_HEIGHT} rounded={0} />;

  const center = { latitude: point.lat, longitude: point.lng };
  return (
    <View
      pointerEvents="none"
      style={[styles.media, { backgroundColor: colors.surface }]}
      accessible
      accessibilityLabel={item.name}
    >
      <MapView
        style={StyleSheet.absoluteFill}
        {...basemapProps(scheme)}
        initialRegion={{
          ...center,
          latitudeDelta: 0.003,
          longitudeDelta: 0.003,
        }}
        scrollEnabled={false}
        zoomEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        showsCompass={false}
        showsBuildings={false}
        toolbarEnabled={false}
        liteMode
      >
        <ViewMarker
          coordinate={center}
          anchor={pinAnchor(placePinSize(false))}
          tappable={false}
        >
          <PlacePin icon={item.icon} color={item.color} />
        </ViewMarker>
      </MapView>
    </View>
  );
}

function PlacePhotoCredit({
  attribution,
  hero,
}: {
  attribution?: string | null;
  hero?: boolean;
}) {
  const t = useTranslations("place");
  return (
    <Text
      variant={hero ? "caption" : "callout"}
      tone={hero ? "primary" : "tertiary"}
      style={hero ? styles.creditPill : styles.attribution}
    >
      {attribution ? `${t("googlePhoto")}, ${attribution}` : t("googlePhoto")}
    </Text>
  );
}

const styles = StyleSheet.create({
  hero: { height: PLACE_HERO_HEIGHT },
  heroEmpty: { alignItems: "center", justifyContent: "center", gap: space.md },
  heroIcon: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  pager: {
    position: "absolute",
    right: space.md,
    bottom: space.md,
    backgroundColor: "rgba(18,18,17,0.6)",
    borderRadius: radius.pill,
    paddingHorizontal: space.sm + 2,
    paddingVertical: 3,
  },
  pagerText: { color: "#FFFFFF" },
  heroCredit: {
    position: "absolute",
    left: space.md,
    right: space.md,
    bottom: space.md,
    alignItems: "flex-start",
  },
  creditPill: {
    color: "#FFFFFF",
    backgroundColor: "rgba(0,0,0,0.7)",
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderRadius: radius.sm,
    overflow: "hidden",
  },
  media: {
    height: MEDIA_HEIGHT,
    overflow: "hidden",
  },
  attribution: { marginTop: space.xs, marginHorizontal: space.gutter },
});

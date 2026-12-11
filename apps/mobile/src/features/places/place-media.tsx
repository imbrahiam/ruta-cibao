import { Image } from "expo-image";
import { useState } from "react";
import { FlatList, StyleSheet, useWindowDimensions, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import type { PlaceFeature } from "@/features/map/data";
import { API_ORIGIN } from "@/lib/config";
import { mediaUrl } from "@/lib/ids";
import { PillButton } from "@/ui/button";
import { PhotoFallback } from "@/ui/cover-photo";
import { categoryIcon } from "@/ui/icon";
import { usePhotoViewer } from "@/ui/photo-viewer";
import { PressableScale } from "@/ui/pressable";
import { Skeleton } from "@/ui/states";
import { Text } from "@/ui/text";
import { radius, space } from "@/ui/theme";
import { useAddPlacePhoto } from "./add-photo";
import { photoCreditOf, useCreditLine } from "./photo-credit";
import type { PlaceInfo } from "./place-data";

export const PLACE_HERO_HEIGHT = 340;
const MEDIA_HEIGHT = 150;

const imageUri = (url: string) => mediaUrl(url, API_ORIGIN);
const isStored = (url: string | null | undefined): url is string =>
  Boolean(url && /^(\/|https?:\/\/)/.test(url));

type Place = NonNullable<PlaceInfo>;
type PanelPhotoProps = {
  place: PlaceInfo;
  feature: PlaceFeature;
  loading: boolean;
};

/**
 * A place's photos, as stored: its own and its neighbours' first, then the
 * thumbnail (its own or Google's) when it has nothing else.
 */
function storedPhotos(
  place: PlaceInfo | undefined,
  fallback?: string | null,
): string[] {
  const own = [place?.imageUrl, ...(place?.photos ?? [])].filter(isStored);
  const thumbnail =
    place && "thumbnailUrl" in place ? place.thumbnailUrl : undefined;
  const extra = own.length ? [] : [thumbnail, fallback].filter(isStored);
  return [...new Set([...own, ...extra])];
}

export function PlacePhotos(props: { place: Place } | PanelPhotoProps) {
  return "feature" in props ? (
    <PanelPhotos {...props} />
  ) : (
    <Hero place={props.place} />
  );
}

/**
 * A place with no photo yet keeps its photo slot: the frame in its category
 * colour, a struck-through camera, a short line and a button to add one.
 */
function NoPhoto({
  placeId,
  icon,
  color,
  height,
}: {
  placeId: string | null | undefined;
  icon: string;
  color: string;
  height: number;
}) {
  const t = useTranslations("place");
  const photo = useAddPlacePhoto(placeId);
  const compact = height < 200;
  return (
    <View style={{ height }}>
      <PhotoFallback
        icon={categoryIcon(icon)}
        color={color}
        missing
        glyph={compact ? 26 : 40}
        badge={compact ? 26 : 32}
        style={compact ? styles.noPhotoCompact : null}
      >
        <Text variant="callout" tone="secondary" style={styles.noPhotoLine}>
          {t("noPhoto")}
        </Text>
        {placeId ? (
          <PillButton
            label={t("addPhoto")}
            icon="camera"
            compact
            fill={false}
            loading={photo.busy}
            onPress={photo.add}
          />
        ) : null}
      </PhotoFallback>
    </View>
  );
}

/** A credit over a photo, legible on any picture. */
function CreditOverlay({ text }: { text: string }) {
  return (
    <View pointerEvents="none" style={styles.creditOverlay}>
      <Text variant="callout" numberOfLines={2} style={styles.creditPill}>
        {text}
      </Text>
    </View>
  );
}

function Hero({ place }: { place: Place }) {
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const width = window.width - insets.left - insets.right;
  const reduced = useReducedMotion();
  const t = useTranslations("place");
  const creditLine = useCreditLine();
  const gallery = usePhotoViewer();
  const [page, setPage] = useState(0);
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const { icon, color } = place.category;
  const stored = storedPhotos(place);

  if (stored.length === 0) {
    return (
      <NoPhoto
        placeId={place.id}
        icon={icon}
        color={color}
        height={PLACE_HERO_HEIGHT}
      />
    );
  }

  const credits = stored.map((url) => creditLine(photoCreditOf(place, url)));
  const credit = credits[page] ?? null;
  return (
    <View style={styles.hero}>
      <FlatList
        data={stored}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(url) => url}
        onMomentumScrollEnd={(event) =>
          setPage(Math.round(event.nativeEvent.contentOffset.x / width))
        }
        renderItem={({ item, index }) => (
          <PressableScale
            onPress={() => gallery.open(stored, index, credits)}
            scaleTo={1}
            accessibilityRole="imagebutton"
            accessibilityLabel={t("photoOpen")}
            style={{ width, height: PLACE_HERO_HEIGHT }}
          >
            {failed.has(item) ? (
              <PhotoFallback
                icon={categoryIcon(icon)}
                color={color}
                glyph={40}
              />
            ) : (
              <Image
                source={imageUri(item)}
                recyclingKey={item}
                contentFit="cover"
                transition={reduced ? 0 : 200}
                style={StyleSheet.absoluteFill}
                onError={() =>
                  setFailed((current) => new Set(current).add(item))
                }
                accessibilityIgnoresInvertColors
              />
            )}
          </PressableScale>
        )}
      />
      {credit && !failed.has(stored[page] ?? "") ? (
        <CreditOverlay text={credit} />
      ) : null}
      {stored.length > 1 ? (
        <View style={styles.pager}>
          <Text variant="caption" weight="600" style={styles.pagerText} tabular>
            {page + 1} / {stored.length}
          </Text>
        </View>
      ) : null}
      {gallery.viewer}
    </View>
  );
}

function PanelPhotos({ feature, place, loading }: PanelPhotoProps) {
  const t = useTranslations("place");
  const creditLine = useCreditLine();
  const [failed, setFailed] = useState<string[]>([]);
  const [loaded, setLoaded] = useState<string | null>(null);
  const gallery = usePhotoViewer();
  const item = feature.properties;
  const stored = storedPhotos(place, item.thumbnailUrl ?? item.thumb);
  const candidates = stored.filter((url) => !failed.includes(url));
  const first = candidates[0];

  if (first) {
    const credits = candidates.map((url) =>
      creditLine(
        photoCreditOf(
          place ?? {
            thumbnailUrl: item.thumbnailUrl,
            thumbnailSource: item.thumbnailSource,
          },
          url,
        ),
      ),
    );
    const credit = credits[0];
    return (
      <View>
        <PressableScale
          onPress={() => gallery.open(candidates, 0, credits)}
          disabled={loaded !== first}
          style={styles.media}
          accessibilityRole="imagebutton"
          accessibilityLabel={t("photoOpen")}
        >
          {loaded !== first ? (
            <Skeleton height={MEDIA_HEIGHT} rounded={0} />
          ) : null}
          <Image
            key={first}
            source={imageUri(first)}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            onLoad={() => setLoaded(first)}
            onError={() => setFailed((urls) => [...urls, first])}
          />
        </PressableScale>
        {loaded === first && credit ? (
          <Text variant="callout" tone="tertiary" style={styles.attribution}>
            {credit}
          </Text>
        ) : null}
        {gallery.viewer}
      </View>
    );
  }
  if (loading) return <Skeleton height={MEDIA_HEIGHT} rounded={0} />;

  // Every photo it had failed to load: the category frame, without the
  // call to add one, since the place does have photos.
  if (stored.length > 0) {
    return (
      <View style={styles.media}>
        <PhotoFallback
          icon={categoryIcon(item.icon)}
          color={item.color}
          glyph={32}
        />
      </View>
    );
  }
  return (
    <NoPhoto
      placeId={item.id}
      icon={item.icon}
      color={item.color}
      height={MEDIA_HEIGHT}
    />
  );
}

const styles = StyleSheet.create({
  hero: { height: PLACE_HERO_HEIGHT },
  noPhotoCompact: { gap: space.sm },
  noPhotoLine: { textAlign: "center", paddingHorizontal: space.gutter },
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
  creditOverlay: {
    position: "absolute",
    left: space.md,
    right: 88,
    bottom: space.md,
    alignItems: "flex-start",
  },
  creditPill: {
    color: "#FFFFFF",
    backgroundColor: "rgba(0,0,0,0.62)",
    paddingHorizontal: space.sm + 2,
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

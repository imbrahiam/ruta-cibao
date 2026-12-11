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
import { haptic, PressableScale } from "@/ui/pressable";
import { Skeleton } from "@/ui/states";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { space, timing } from "@/ui/theme";
import { useAddPlacePhoto } from "./add-photo";
import { photoCreditOf, useCreditLine } from "./photo-credit";
import type { PlaceInfo } from "./place-data";

/** The hero's height below the status bar; it also runs up under it. */
export const PLACE_HERO_HEIGHT = 340;
const MEDIA_HEIGHT = 150;
/** The top scrim under the header's glass buttons: 35 % black fading out. */
const SCRIM_HEIGHT = 120;
const SCRIM_OPACITY = 0.35;
const STORY_HEIGHT = 3;
const STORY_BOTTOM = 12;
const STORY_REST_OPACITY = 0.4;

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

/** Whether the place page opens on a photo (else on the no-photo slot). */
export function hasPlacePhoto(place: PlaceInfo | undefined): boolean {
  return storedPhotos(place).length > 0;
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
 * colour with the add-photo badge, a short line and a button to add one.
 */
function NoPhoto({
  placeId,
  icon,
  color,
  height,
  top = 0,
}: {
  placeId: string | null | undefined;
  icon: string;
  color: string;
  height: number;
  /** Room left for the status bar when the slot runs under it. */
  top?: number;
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
        style={[compact ? styles.noPhotoCompact : null, { paddingTop: top }]}
      >
        <Text variant="callout" tone="secondary" style={styles.noPhotoLine}>
          {t("noPhoto")}
        </Text>
        {placeId ? (
          <PillButton
            label={t("addPhoto")}
            icon="imagePlus"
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

/** Who took the photo, as one frosted capsule on the picture. */
function CreditTag({ text, bottom }: { text: string; bottom: number }) {
  return (
    <View pointerEvents="none" style={[styles.credit, { bottom }]}>
      <StatusTag label={text} solid style={styles.creditTag} />
    </View>
  );
}

/** One thin bar per photo along the bottom, the current one solid. */
function StoryBars({
  photos,
  page,
}: {
  photos: readonly string[];
  page: number;
}) {
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.stories}
    >
      {photos.map((url, index) => (
        <View
          key={url}
          style={[
            styles.story,
            { opacity: index === page ? 1 : STORY_REST_OPACITY },
          ]}
        />
      ))}
    </View>
  );
}

/**
 * The place page's photos, edge to edge and up under the status bar and the
 * transparent header: a dark scrim at the top keeps the back and menu
 * buttons legible, story bars at the bottom say there is more.
 */
function Hero({ place }: { place: Place }) {
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const width = window.width - insets.left - insets.right;
  const height = PLACE_HERO_HEIGHT + insets.top;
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
        height={height}
        top={insets.top}
      />
    );
  }

  const credits = stored.map((url) => creditLine(photoCreditOf(place, url)));
  const credit = credits[page] ?? null;
  const several = stored.length > 1;
  return (
    <View style={{ height }}>
      <FlatList
        data={stored}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(url) => url}
        onMomentumScrollEnd={(event) => {
          const next = Math.round(event.nativeEvent.contentOffset.x / width);
          if (next === page) return;
          setPage(next);
          haptic("selection");
        }}
        renderItem={({ item, index }) => (
          <PressableScale
            onPress={() => gallery.open(stored, index, credits)}
            scaleTo={1}
            accessibilityRole="imagebutton"
            accessibilityLabel={t("photoOpen")}
            style={{ width, height }}
          >
            {failed.has(item) ? (
              <PhotoFallback
                icon={categoryIcon(icon)}
                color={color}
                glyph={40}
                style={{ paddingTop: insets.top }}
              />
            ) : (
              <Image
                source={imageUri(item)}
                recyclingKey={item}
                contentFit="cover"
                transition={reduced ? 0 : timing.image}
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
      <View
        pointerEvents="none"
        style={[
          styles.scrim,
          {
            experimental_backgroundImage: `linear-gradient(180deg, rgba(0, 0, 0, ${SCRIM_OPACITY}), rgba(0, 0, 0, 0))`,
          },
        ]}
      />
      {credit && !failed.has(stored[page] ?? "") ? (
        <CreditTag
          text={credit}
          bottom={several ? STORY_BOTTOM + STORY_HEIGHT + space.sm : space.md}
        />
      ) : null}
      {several ? <StoryBars photos={stored} page={page} /> : null}
      {gallery.viewer}
    </View>
  );
}

function PanelPhotos({ feature, place, loading }: PanelPhotoProps) {
  const t = useTranslations("place");
  const reduced = useReducedMotion();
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
            transition={reduced ? 0 : timing.image}
            onLoad={() => setLoaded(first)}
            onError={() => setFailed((urls) => [...urls, first])}
          />
        </PressableScale>
        {loaded === first && credit ? (
          <CreditTag text={credit} bottom={space.sm} />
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
  noPhotoCompact: { gap: space.sm },
  noPhotoLine: { textAlign: "center", paddingHorizontal: space.gutter },
  scrim: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: SCRIM_HEIGHT,
  },
  credit: {
    position: "absolute",
    left: space.md,
    right: space.md,
    alignItems: "flex-start",
  },
  creditTag: { maxWidth: "100%" },
  stories: {
    position: "absolute",
    left: space.md,
    right: space.md,
    bottom: STORY_BOTTOM,
    flexDirection: "row",
    gap: space.xs,
  },
  story: {
    flex: 1,
    height: STORY_HEIGHT,
    borderRadius: STORY_HEIGHT / 2,
    backgroundColor: "#FFFFFF",
  },
  media: {
    height: MEDIA_HEIGHT,
    overflow: "hidden",
  },
});

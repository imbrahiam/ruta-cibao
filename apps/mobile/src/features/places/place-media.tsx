import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { FlatList, StyleSheet, useWindowDimensions, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import type { PlaceFeature } from "@/features/map/data";
import { API_ORIGIN } from "@/lib/config";
import { mediaUrl } from "@/lib/ids";
import { PillButton } from "@/ui/button";
import { PhotoFallback, useCoverPhotoState } from "@/ui/cover-photo";
import { DETAIL_HEADER_ROW as HEADER_ROW } from "@/ui/detail-chrome";
import { categoryIcon } from "@/ui/icon";
import { ACTIVITY_LEAD } from "@/ui/list";
import { usePhotoViewer } from "@/ui/photo-viewer";
import { PressableScale } from "@/ui/pressable";
import { Skeleton } from "@/ui/states";
import { OVER_PHOTO } from "@/ui/surfaces";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { radius, space, timing } from "@/ui/theme";
import { useAddPlacePhoto } from "./add-photo";
import { photoCreditOf, useCreditLine } from "./photo-credit";
import type { PlaceInfo } from "./place-data";

/** The hero's height below the status bar; it also runs up under it. */
export const PLACE_HERO_HEIGHT = 340;
/**
 * The place's photo in the map sheet's panel: a rounded card on the sheet's
 * gutter, in line with the action tiles above it.
 */
const SHEET_PHOTO_HEIGHT = 160;
/** Its empty slot there is a shorter row: the symbol, the line and the pill. */
const SHEET_NO_PHOTO_HEIGHT = 104;
/** The kind's symbol in the sheet's empty slot, and on the page's. */
const SHEET_GLYPH = 28;
const HERO_GLYPH = 40;

/** The system header row's height under the status bar; the hero's content clears it. */
export { HEADER_ROW };
/**
 * The no-photo slot's height below the status bar on the place page: the
 * header row and room for the glyph, a line and the add-photo pill.
 */
export const NO_PHOTO_HERO_HEIGHT = HEADER_ROW + 160;
/** The top scrim under the clock and the glass buttons, in three stops. */
const SCRIM_BELOW_STATUS_BAR = 64;
const CREDIT_INSET = space.md;
const STORY_HEIGHT = 3;
const STORY_BOTTOM = space.md;
const STORY_REST_OPACITY = 0.4;

const imageUri = (url: string) => mediaUrl(url, API_ORIGIN);
const isStored = (url: string | null | undefined): url is string =>
  Boolean(url && /^(\/|https?:\/\/)/.test(url));

type Place = NonNullable<PlaceInfo>;
type PanelPhotoProps = {
  place: PlaceInfo;
  feature: PlaceFeature;
  loading: boolean;
  /** Makes the photo slot one button that opens the place's page. */
  onOpen?: () => void;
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
 * A place with no photo yet keeps its photo slot, a quiet neutral surface
 * with no wash of the category's colour: the kind's symbol in its ink on the
 * standard 48 glyph tile, a short line and one compact button to add a
 * photo. On the page it is a centred column under the header; in the map
 * sheet (`row`) the symbol stands at the left with the line and the button
 * beside it, so the slot is short and nothing in it floats in empty space.
 */
function NoPhoto({
  placeId,
  icon,
  color,
  height,
  top = 0,
  row = false,
}: {
  placeId: string | null | undefined;
  icon: string;
  color: string;
  height: number;
  /** Room left for the status bar and header when the slot runs under them. */
  top?: number;
  row?: boolean;
}) {
  const t = useTranslations("place");
  const photo = useAddPlacePhoto(placeId);
  const add = placeId ? (
    <PillButton
      label={t("addPhoto")}
      icon="imagePlus"
      compact
      fill={false}
      kind="tonal"
      loading={photo.busy}
      onPress={photo.add}
    />
  ) : null;
  if (row) {
    return (
      <PhotoFallback
        icon={categoryIcon(icon)}
        color={color}
        tile={ACTIVITY_LEAD}
        fill={false}
        style={[styles.noPhotoRow, { minHeight: height }]}
      >
        <View style={styles.noPhotoCopy}>
          <Text variant="label">{t("noPhoto")}</Text>
          {add}
        </View>
      </PhotoFallback>
    );
  }
  return (
    <View style={{ height }}>
      <PhotoFallback
        icon={categoryIcon(icon)}
        color={color}
        tile={ACTIVITY_LEAD}
        style={{ paddingTop: top }}
      >
        <Text variant="label" style={styles.noPhotoLine}>
          {t("noPhoto")}
        </Text>
        {add}
      </PhotoFallback>
    </View>
  );
}

/** Who took the photo, as one frosted capsule at the picture's bottom left. */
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
 * One page of the hero: the photo over a shimmer until it arrives, and the
 * kind's symbol when it fails, which no longer opens the gallery.
 */
function HeroPhoto({
  url,
  index,
  total,
  width,
  height,
  top,
  icon,
  color,
  onFailed,
  onOpen,
}: {
  url: string;
  index: number;
  total: number;
  width: number;
  height: number;
  /** Room under the status bar and the header for the symbol. */
  top: number;
  icon: string;
  color: string;
  onFailed: (url: string) => void;
  onOpen: () => void;
}) {
  const t = useTranslations("place");
  const { photo, status } = useCoverPhotoState(imageUri(url), {
    shimmer: true,
  });
  useEffect(() => {
    if (status === "failed") onFailed(url);
  }, [status, url, onFailed]);
  const failed = status === "failed";
  return (
    <PressableScale
      onPress={onOpen}
      disabled={failed}
      scaleTo={1}
      accessibilityRole={failed ? undefined : "imagebutton"}
      accessibilityLabel={t("photoOf", { number: index + 1, total })}
      accessibilityHint={failed ? undefined : t("photoOpen")}
      testID={`place-photo-${index}`}
      style={{ width, height }}
    >
      {failed ? (
        <PhotoFallback
          icon={categoryIcon(icon)}
          color={color}
          glyph={HERO_GLYPH}
          style={{ paddingTop: top }}
        />
      ) : (
        photo
      )}
    </PressableScale>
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
  const noPhotoHeight = NO_PHOTO_HERO_HEIGHT + insets.top;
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
        height={noPhotoHeight}
        top={insets.top + HEADER_ROW}
      />
    );
  }

  const credits = stored.map((url) => creditLine(photoCreditOf(place, url)));
  const credit = credits[page] ?? null;
  const several = stored.length > 1;
  return (
    <View>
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
          }}
          renderItem={({ item, index }) => (
            <HeroPhoto
              url={item}
              index={index}
              total={stored.length}
              width={width}
              height={height}
              top={insets.top + HEADER_ROW}
              icon={icon}
              color={color}
              onFailed={(url) =>
                setFailed((current) =>
                  current.has(url) ? current : new Set(current).add(url),
                )
              }
              onOpen={() => {
                const open = stored.filter((url) => !failed.has(url));
                gallery.open(
                  open,
                  Math.max(0, open.indexOf(item)),
                  open.map((url) => credits[stored.indexOf(url)] ?? null),
                );
              }}
            />
          )}
        />
        <View
          pointerEvents="none"
          style={[
            styles.scrim,
            {
              height: insets.top + SCRIM_BELOW_STATUS_BAR,
              experimental_backgroundImage: OVER_PHOTO.scrimTop,
            },
          ]}
        />
        {several ? <StoryBars photos={stored} page={page} /> : null}
        {gallery.viewer}
      </View>
      {credits.some(Boolean) ? (
        // The line is kept while any photo has a credit, so a swipe never
        // moves the page.
        <Text
          variant="callout"
          tone="secondary"
          numberOfLines={1}
          style={styles.heroCredit}
        >
          {credit && !failed.has(stored[page] ?? "") ? credit : "\u00a0"}
        </Text>
      ) : null}
    </View>
  );
}

function PanelPhotos({ feature, place, loading, onOpen }: PanelPhotoProps) {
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
      <View style={styles.panelFrame}>
        <PressableScale
          onPress={onOpen ?? (() => gallery.open(candidates, 0, credits))}
          disabled={loaded !== first}
          testID="place-photo"
          style={[styles.rounded, styles.media]}
          accessibilityRole={onOpen ? "button" : "imagebutton"}
          accessibilityLabel={
            onOpen ? t("photoDetails", { name: item.name }) : t("photoOpen")
          }
        >
          {loaded !== first ? (
            <Skeleton height={SHEET_PHOTO_HEIGHT} rounded={radius.card} />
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
          <CreditTag text={credit} bottom={CREDIT_INSET} />
        ) : null}
        {gallery.viewer}
      </View>
    );
  }
  // The marker had no photo to show, so the place almost surely has none
  // either: hold the no-photo row's height, so the sheet does not jump.
  if (loading) {
    return (
      <View style={styles.panelFrame}>
        <Skeleton height={SHEET_NO_PHOTO_HEIGHT} rounded={radius.card} />
      </View>
    );
  }

  // Every photo it had failed to load: the category frame, without the
  // call to add one, since the place does have photos.
  if (stored.length > 0) {
    return (
      <View style={styles.panelFrame}>
        <PressableScale
          onPress={onOpen}
          disabled={!onOpen}
          style={[styles.rounded, styles.media]}
          accessibilityRole={onOpen ? "button" : undefined}
          accessibilityLabel={
            onOpen ? t("photoDetails", { name: item.name }) : undefined
          }
        >
          <PhotoFallback
            icon={categoryIcon(item.icon)}
            color={item.color}
            glyph={SHEET_GLYPH}
          />
        </PressableScale>
      </View>
    );
  }
  return (
    <View style={[styles.panelFrame, styles.rounded]}>
      <NoPhoto
        placeId={item.id}
        icon={item.icon}
        color={item.color}
        height={SHEET_NO_PHOTO_HEIGHT}
        row
      />
    </View>
  );
}

const styles = StyleSheet.create({
  noPhotoLine: { textAlign: "center", paddingHorizontal: space.gutter },
  noPhotoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.md,
  },
  noPhotoCopy: { flex: 1, alignItems: "flex-start", gap: space.sm },
  /** The sheet's photo card sits on the gutter the header and tiles keep. */
  panelFrame: { marginHorizontal: space.gutter },
  scrim: { position: "absolute", top: 0, left: 0, right: 0 },
  credit: {
    position: "absolute",
    left: CREDIT_INSET,
    right: CREDIT_INSET,
  },
  creditTag: { maxWidth: "100%" },
  /** Under the hero on the page, so no floating button ever passes over it. */
  heroCredit: { paddingHorizontal: space.gutter, paddingTop: space.md },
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
    backgroundColor: OVER_PHOTO.glyph,
  },
  rounded: {
    borderRadius: radius.card,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  media: { height: SHEET_PHOTO_HEIGHT },
});

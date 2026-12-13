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
import { CategoryModel, KindWash, ModelSlot } from "@/ui/category-model";
import { DETAIL_HEADER_ROW as HEADER_ROW } from "@/ui/detail-chrome";
import { usePhotoViewer } from "@/ui/photo-viewer";
import { haptic, PressableScale } from "@/ui/pressable";
import { Skeleton } from "@/ui/states";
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
export const SHEET_PHOTO_HEIGHT = 160;
/** Its empty slot there is a shorter row: the model, the line and the pill. */
export const SHEET_NO_PHOTO_HEIGHT = 104;
/** The kind's model in the sheet's empty slot, and on the page's. */
const SHEET_MODEL = 72;
const HERO_MODEL = 88;

/** The system header row's height under the status bar; the hero's content clears it. */
export { HEADER_ROW };
/**
 * The no-photo slot's height below the status bar on the place page: the
 * header row and room for the glyph, a line and the add-photo pill.
 */
export const NO_PHOTO_HERO_HEIGHT = HEADER_ROW + 200;
/** The top scrim under the clock and the glass buttons, in three stops. */
const SCRIM_BELOW_STATUS_BAR = 64;
const SCRIM = `linear-gradient(180deg, rgba(0, 0, 0, 0.5), rgba(0, 0, 0, 0.25) 55%, rgba(0, 0, 0, 0))`;
const CREDIT_INSET = 12;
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
 * A place with no photo yet keeps its photo slot, on its kind's soft wash:
 * the kind's model, a short line and one compact button to add a photo. On
 * the page it is a centred column under the header; in the map sheet (`row`)
 * the model stands at the left with the line and the button beside it, so the
 * slot is short and nothing in it floats in empty space.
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
      <View style={[styles.noPhotoRow, { minHeight: height }]}>
        <KindWash color={color} />
        <CategoryModel
          icon={icon}
          color={color}
          size={SHEET_MODEL}
          glyph={36}
        />
        <View style={styles.noPhotoCopy}>
          <Text variant="label">{t("noPhoto")}</Text>
          {add}
        </View>
      </View>
    );
  }
  return (
    <View style={[styles.noPhoto, { height, paddingTop: top }]}>
      <KindWash color={color} />
      <CategoryModel icon={icon} color={color} size={HERO_MODEL} glyph={44} />
      <Text variant="label" style={styles.noPhotoLine}>
        {t("noPhoto")}
      </Text>
      {add}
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
                <ModelSlot
                  icon={icon}
                  color={color}
                  portion={0.3}
                  glyph={44}
                  style={{ paddingTop: insets.top + HEADER_ROW }}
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
              height: insets.top + SCRIM_BELOW_STATUS_BAR,
              experimental_backgroundImage: SCRIM,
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
  if (loading) {
    return (
      <View style={styles.panelFrame}>
        <Skeleton height={SHEET_PHOTO_HEIGHT} rounded={radius.card} />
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
          <ModelSlot
            icon={item.icon}
            color={item.color}
            portion={0.5}
            glyph={36}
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
  noPhoto: { alignItems: "center", justifyContent: "center", gap: 12 },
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
  heroCredit: { paddingHorizontal: space.gutter, paddingTop: space.sm + 4 },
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
  rounded: {
    borderRadius: radius.card,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  media: { height: SHEET_PHOTO_HEIGHT },
});

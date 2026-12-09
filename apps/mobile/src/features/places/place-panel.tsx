import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import {
  Bookmark,
  BookmarkCheck,
  Info,
  MapPin,
  MessageCircle,
  Phone,
  Share2,
  ShieldCheck,
} from "lucide-react-native";
import { useState } from "react";
import { Linking, Share, StyleSheet, View } from "react-native";
import MapView from "react-native-maps";
import { useTranslations } from "use-intl";
import { basemapProps } from "@/features/map/basemap";
import { type PlaceFeature, placePoint } from "@/features/map/data";
import { ExternalDirectionsButton } from "@/features/map/external-directions";
import { focusOnMap } from "@/features/map/focus";
import { PlacePin, pinAnchor, placePinSize } from "@/features/map/markers";
import { ViewMarker } from "@/features/map/view-marker";
import { isNetworkError } from "@/features/offline/fallback";
import { SavedCopyNotice } from "@/features/offline/saved-copy-notice";
import { ContentMenu } from "@/features/safety/content-menu";
import { orpc } from "@/lib/api";
import { API_ORIGIN } from "@/lib/config";
import { mediaUrl } from "@/lib/ids";
import { shareUrl } from "@/lib/share";
import { Button } from "@/ui/button";
import { CategoryBadge } from "@/ui/category-badge";
import { Facts, timeFact, townFact } from "@/ui/facts";
import { usePhotoViewer } from "@/ui/photo-viewer";
import { PressableScale } from "@/ui/pressable";
import { SheetHeader } from "@/ui/sheet-header";
import { ErrorStateView, Skeleton, SkeletonLine } from "@/ui/states";
import { IconButton } from "@/ui/surfaces";
import { Badge } from "@/ui/tags";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";
import { NearbyPlaces } from "./nearby-places";
import { usePlaceDetail, usePlaceSave } from "./place-data";
import { PlaceVerification } from "./place-verification";

type PlaceInfo = ReturnType<typeof usePlaceDetail>["data"];
const MEDIA_HEIGHT = 150;

export function PlacePanel({
  feature,
  municipality,
  onClose,
}: {
  feature: PlaceFeature;
  municipality: string;
  onClose: () => void;
}) {
  const t = useTranslations();
  const toast = useToast();
  const item = feature.properties;
  const detail = usePlaceDetail(item.slug);
  const place = detail.data;
  const point = place?.location ?? placePoint(feature);
  const saved = usePlaceSave(item);
  const business = useQuery({
    ...orpc.businesses.claimState.queryOptions({ input: { placeId: item.id } }),
    enabled: Boolean(place) && !place?.savedCopyAt,
  });
  const contact = place?.savedCopyAt ? place.offlineBusiness : business.data;
  const openContact = (url: string) =>
    void Linking.openURL(url).catch(() =>
      toast.show({ title: t("common.errorTitle"), tone: "error" }),
    );
  const verified = place?.trust?.state === "established";

  return (
    <View style={styles.body}>
      <SheetHeader
        title={item.name}
        onClose={onClose}
        leading={
          <CategoryBadge
            icon={item.icon}
            color={item.color}
            size={44}
            inverse
          />
        }
      />
      <Facts
        facts={[
          { text: item.categoryName },
          townFact(place?.municipality.name ?? municipality),
        ]}
      />
      {verified ? (
        <Badge
          label={t("place.trust.established")}
          icon={ShieldCheck}
          tone="success"
        />
      ) : null}
      <View style={styles.actions}>
        <View style={styles.action}>
          <ExternalDirectionsButton
            point={point}
            name={item.name}
            label={t("place.directions")}
          />
        </View>
        <IconButton
          icon={saved.selected ? BookmarkCheck : Bookmark}
          label={t(saved.selected ? "place.savedLabel" : "place.save")}
          onPress={saved.toggle}
          selected={saved.selected}
        />
        <IconButton
          icon={Share2}
          label={t("common.share")}
          onPress={() => {
            void Share.share({
              title: item.name,
              message: `${item.name}\n${shareUrl({ kind: "place", ref: item.slug })}`,
            }).catch(() =>
              toast.show({ title: t("common.errorTitle"), tone: "error" }),
            );
          }}
        />
        {!place?.isMine ? (
          <ContentMenu
            target={{ kind: "place", ref: item.slug }}
            onHidden={onClose}
          />
        ) : null}
      </View>

      <PlaceMedia feature={feature} detail={place} loading={detail.isPending} />
      <SavedCopyNotice date={place?.savedCopyAt} />
      {detail.isPending ? (
        <View style={styles.body}>
          <SkeletonLine width="70%" />
          <Skeleton height={64} rounded={radius.card} />
        </View>
      ) : detail.isError ? (
        <ErrorStateView
          offline={isNetworkError(detail.error)}
          onRetry={() => void detail.refetch()}
        />
      ) : null}
      {place?.address ? (
        <Facts facts={[{ icon: MapPin, text: place.address }]} />
      ) : null}
      {place?.description ? (
        <Text tone="secondary">{place.description}</Text>
      ) : null}
      {contact?.openingHours ? (
        <Facts facts={[timeFact(contact.openingHours)]} />
      ) : null}
      {contact?.contactPhone || contact?.whatsapp ? (
        <View style={styles.actions}>
          {contact.contactPhone ? (
            <Button
              label={t("place.call")}
              icon={Phone}
              variant="secondary"
              onPress={() =>
                openContact(
                  `tel:${contact.contactPhone?.replace(/[^\d+]/g, "")}`,
                )
              }
            />
          ) : null}
          {contact.whatsapp ? (
            <Button
              label={t("place.whatsapp")}
              icon={MessageCircle}
              variant="secondary"
              onPress={() =>
                openContact(
                  `https://wa.me/${contact.whatsapp?.replace(/\D/g, "")}`,
                )
              }
            />
          ) : null}
        </View>
      ) : null}
      {place?.trust && !place.isMine && !place.savedCopyAt ? (
        <PlaceVerification place={{ ...place, trust: place.trust }} report />
      ) : null}
      <NearbyPlaces
        slug={item.slug}
        point={point}
        enabled={Boolean(place && !place.savedCopyAt)}
        onPlace={(slug) => focusOnMap("place", slug)}
      />
      <Button
        label={t("map.details")}
        icon={Info}
        variant="secondary"
        block
        onPress={() =>
          router.push({
            pathname: "/place/[slug]",
            params: { slug: item.slug },
          })
        }
      />
    </View>
  );
}

function PlaceMedia({
  feature,
  detail,
  loading,
}: {
  feature: PlaceFeature;
  detail: PlaceInfo;
  loading: boolean;
}) {
  const t = useTranslations("place");
  const { colors, scheme } = useTheme();
  const [failed, setFailed] = useState<string[]>([]);
  const [loaded, setLoaded] = useState<string | null>(null);
  const gallery = usePhotoViewer();
  const item = feature.properties;
  const thumbnail =
    detail && "thumbnailUrl" in detail ? detail.thumbnailUrl : null;
  const image = detail?.imageUrl;
  const candidates = Array.from(
    new Set(
      [
        thumbnail,
        ...(detail?.photos ?? []),
        item.thumbnailUrl ?? item.thumb,
        image && /^(\/|https?:\/\/)/.test(image) ? image : null,
      ]
        .filter((url): url is string => Boolean(url))
        .map((url) => mediaUrl(url, API_ORIGIN)),
    ),
  ).filter((url) => !failed.includes(url));
  const first = candidates[0];
  const attribution =
    detail &&
    "thumbnailSource" in detail &&
    detail.thumbnailUrl &&
    first === mediaUrl(detail.thumbnailUrl, API_ORIGIN)
      ? detail.thumbnailSource === "google"
        ? (detail.thumbnailAttribution ?? null)
        : undefined
      : item.thumbnailSource === "google" &&
          item.thumbnailUrl &&
          first === mediaUrl(item.thumbnailUrl, API_ORIGIN)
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
            <Skeleton height={MEDIA_HEIGHT} rounded={radius.card} />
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
          <Text variant="callout" tone="tertiary" style={styles.attribution}>
            {attribution
              ? `${t("googlePhoto")}, ${attribution}`
              : t("googlePhoto")}
          </Text>
        ) : null}
        {gallery.viewer}
      </View>
    );
  }
  if (loading) return <Skeleton height={MEDIA_HEIGHT} rounded={radius.card} />;

  const point = detail?.location ?? placePoint(feature);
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

const styles = StyleSheet.create({
  body: { gap: space.md },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.sm,
  },
  action: { flexGrow: 1, flexBasis: 146 },
  media: {
    height: MEDIA_HEIGHT,
    borderRadius: radius.card,
    overflow: "hidden",
  },
  attribution: { marginTop: space.xs },
});

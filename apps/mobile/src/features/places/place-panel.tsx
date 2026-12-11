import { router } from "expo-router";
import { Info } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { type PlaceFeature, placePoint } from "@/features/map/data";
import { focusOnMap } from "@/features/map/focus";
import { isNetworkError } from "@/features/offline/fallback";
import { SavedCopyNotice } from "@/features/offline/saved-copy-notice";
import { PillButton } from "@/ui/button";
import { ErrorStateView, Skeleton, SkeletonLine } from "@/ui/states";
import { radius, space } from "@/ui/theme";
import { NearbyPlaces } from "./nearby-places";
import { usePlaceBusiness, usePlaceDetail, usePlaceSave } from "./place-data";
import { PlacePhotos } from "./place-media";
import { PlaceActions, PlaceFacts, PlaceHeader } from "./place-sections";
import { PlaceVerification } from "./place-verification";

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
  const item = feature.properties;
  const detail = usePlaceDetail(item.slug);
  const place = detail.data;
  const point = place?.location ?? placePoint(feature);
  const saved = usePlaceSave(item);
  const business = usePlaceBusiness(item.id, place);

  return (
    <View style={styles.body}>
      <View style={styles.section}>
        <PlaceHeader
          name={item.name}
          category={{
            name: item.categoryName,
            icon: item.icon,
            color: item.color,
          }}
          municipality={place?.municipality.name ?? municipality}
          trust={place?.trust}
          onClose={onClose}
        />
        <PlaceActions
          item={item}
          saved={saved}
          isMine={place?.isMine}
          onClose={onClose}
        />
      </View>
      <PlacePhotos
        feature={feature}
        place={place}
        point={point}
        loading={detail.isPending}
      />
      <View style={styles.section}>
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
        <PlaceFacts
          place={place}
          contact={place?.savedCopyAt ? place.offlineBusiness : business}
        />
        <PlaceVerification place={place} report />
        <NearbyPlaces
          slug={item.slug}
          point={point}
          enabled={Boolean(place && !place.savedCopyAt)}
          onPlace={(slug) => focusOnMap("place", slug)}
        />
        <PillButton
          label={t("map.details")}
          icon={Info}
          kind="quiet"
          onPress={() =>
            router.push({
              pathname: "/place/[slug]",
              params: { slug: item.slug },
            })
          }
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.md },
  section: { gap: space.md, paddingHorizontal: space.gutter },
});

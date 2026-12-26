import { router } from "expo-router";
import { useRef } from "react";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { type PlaceFeature, placePoint } from "@/features/map/data";
import { focusOnMap } from "@/features/map/focus";
import { isNetworkError } from "@/features/offline/fallback";
import { SavedCopyNotice } from "@/features/offline/saved-copy-notice";
import { PillButton } from "@/ui/button";
import { RowsSkeleton } from "@/ui/rows-skeleton";
import { ErrorStateView, Reveal } from "@/ui/states";
import { space } from "@/ui/theme";
import { NearbyPlaces } from "./nearby-places";
import { usePlaceBusiness, usePlaceDetail, usePlaceSave } from "./place-data";
import { PlacePhotos } from "./place-media";
import { PlaceActions, PlaceFacts, PlaceHeader } from "./place-sections";
import { PlaceVerification } from "./place-verification";

type PanelProps = {
  feature: PlaceFeature;
  municipality: string;
  onClose: () => void;
};

/**
 * The fixed top of a place's map sheet: its name, the "…" menu (not on one's
 * own place) and the way out, its category and town, then the action row with
 * directions first. It stays in view at every detent while the rest scrolls
 * under it.
 */
export function PlaceSheetHeader({
  feature,
  municipality,
  onClose,
}: PanelProps) {
  const item = feature.properties;
  const place = usePlaceDetail(item.slug).data;
  const saved = usePlaceSave(item);
  return (
    <View style={styles.body}>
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
        menu={
          place?.isMine
            ? null
            : { target: { kind: "place", ref: item.slug }, onHidden: onClose }
        }
      />
      <PlaceActions
        item={item}
        saved={saved}
        sheet
        directions={{
          point: place?.location ?? placePoint(feature),
          name: item.name,
          address: place?.address,
        }}
      />
    </View>
  );
}

/**
 * The rest of a place in the map sheet: its photo and the way to its page
 * first, then facts, verification and neighbours. It reports how tall the
 * photo and "Ver detalles" stand together: with the header, that is what the
 * sheet shows at rest, so the way to the page is never below the fold.
 */
export function PlacePanel({
  feature,
  onLeadLayout,
}: Pick<PanelProps, "feature"> & {
  onLeadLayout?: (height: number) => void;
}) {
  const t = useTranslations();
  const lead = useRef({ photo: -1, details: -1 });
  const measureLead = (part: "photo" | "details", height: number) => {
    lead.current[part] = height;
    const { photo, details } = lead.current;
    if (photo >= 0 && details >= 0) onLeadLayout?.(photo + space.md + details);
  };
  const item = feature.properties;
  const detail = usePlaceDetail(item.slug);
  const place = detail.data;
  const point = place?.location ?? placePoint(feature);
  const business = usePlaceBusiness(item.id, place);
  const details = () =>
    router.push({ pathname: "/place/[slug]", params: { slug: item.slug } });

  return (
    <View style={styles.body}>
      <View
        onLayout={(event) =>
          measureLead("photo", event.nativeEvent.layout.height)
        }
      >
        <PlacePhotos
          feature={feature}
          place={place}
          loading={detail.isPending}
          onOpen={details}
        />
      </View>
      <View style={styles.section}>
        <View
          onLayout={({ nativeEvent: { layout } }) =>
            measureLead("details", layout.y + layout.height)
          }
        >
          <PillButton
            label={t("map.details")}
            icon="chevronRight"
            kind="tonal"
            onPress={details}
          />
        </View>
        <SavedCopyNotice date={place?.savedCopyAt} fill="paper3" />
        {detail.isPending ? (
          <RowsSkeleton fill="paper3" />
        ) : detail.isError ? (
          <ErrorStateView
            offline={isNetworkError(detail.error)}
            onRetry={() => void detail.refetch()}
            layout="banner"
          />
        ) : null}
        {place ? (
          // Mounted only once the place is here, so it fades in over the skeleton.
          <Reveal style={styles.body}>
            <PlaceFacts
              place={place}
              contact={place.savedCopyAt ? place.offlineBusiness : business}
              fill="paper3"
              compactHours
            />
            <PlaceVerification place={place} report />
            <NearbyPlaces
              slug={item.slug}
              point={point}
              enabled={!place.savedCopyAt}
              onPlace={(slug) => focusOnMap("place", slug)}
            />
          </Reveal>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.md },
  section: { gap: space.md, paddingHorizontal: space.gutter },
});

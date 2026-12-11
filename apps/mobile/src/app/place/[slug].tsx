import { router, Stack, useLocalSearchParams } from "expo-router";
import { ChevronLeft, Flag, MapPin, Store } from "lucide-react-native";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { useMemberAction } from "@/features/auth/session";
import { ExternalDirectionsButton } from "@/features/map/external-directions";
import { isNetworkError } from "@/features/offline/fallback";
import { SavedCopyNotice } from "@/features/offline/saved-copy-notice";
import { NearbyPlaces } from "@/features/places/nearby-places";
import {
  usePlaceBusiness,
  usePlaceDetail,
  usePlaceSave,
} from "@/features/places/place-data";
import { PLACE_HERO_HEIGHT, PlacePhotos } from "@/features/places/place-media";
import {
  PlaceActions,
  PlaceFacts,
  PlaceHeader,
} from "@/features/places/place-sections";
import { PlaceVerification } from "@/features/places/place-verification";
import { ContentMenu } from "@/features/safety/content-menu";
import { ACTION_BAR_SPACE, ActionBar, PillButton } from "@/ui/button";
import { GlyphDisc } from "@/ui/category-badge";
import { ErrorStateView, Skeleton, StateView } from "@/ui/states";
import { Card, IconButton } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";

export default function PlaceScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const t = useTranslations();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const asMember = useMemberAction();
  const detail = usePlaceDetail(slug);
  const place = detail.data;
  const saved = usePlaceSave({ id: place?.id ?? "", slug });
  const owner = usePlaceBusiness(place?.id ?? "", place);
  const close = () => router.back();

  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View
        style={[
          styles.bar,
          {
            paddingTop: insets.top + space.xs,
            paddingLeft: insets.left + space.md,
            paddingRight: insets.right + space.md,
          },
        ]}
      >
        <IconButton
          icon={ChevronLeft}
          label={t("common.back")}
          variant="glass"
          onPress={close}
        />
        {place && !place.isMine ? (
          <ContentMenu
            target={{ kind: "place", ref: place.slug }}
            onHidden={close}
            variant="glass"
          />
        ) : null}
      </View>
      {detail.isPending ? (
        <>
          <Skeleton height={PLACE_HERO_HEIGHT} rounded={0} />
          <View style={styles.body}>
            <Skeleton width="75%" height={32} />
            <Skeleton width="48%" height={30} rounded={radius.pill} />
            <Skeleton height={80} rounded={radius.card} />
          </View>
        </>
      ) : !place ? (
        <View style={styles.empty}>
          {isNetworkError(detail.error) ? (
            <ErrorStateView offline onRetry={() => void detail.refetch()} />
          ) : (
            <StateView
              icon={MapPin}
              title={t("place.missingTitle")}
              body={t("place.missingBody")}
              action={{
                label: t("common.retry"),
                onPress: () => void detail.refetch(),
              }}
            />
          )}
        </View>
      ) : (
        <>
          <ScrollView
            contentContainerStyle={{
              paddingLeft: insets.left,
              paddingRight: insets.right,
              paddingBottom: ACTION_BAR_SPACE + insets.bottom,
            }}
          >
            <PlacePhotos place={place} />
            <View style={styles.body}>
              <SavedCopyNotice date={place.savedCopyAt} />
              <PlaceHeader
                name={place.name}
                category={place.category}
                municipality={place.municipality.name}
                trust={place.trust}
              />
              <PlaceActions item={place} saved={saved} />
              <PlaceFacts
                place={place}
                contact={owner ?? place.offlineBusiness}
              />
              <PlaceVerification place={place} />
              {owner?.claimable && !owner.claimed ? (
                <Card style={styles.block}>
                  <View style={styles.row}>
                    <GlyphDisc icon={Store} tint="brand" />
                    <Text variant="heading">{t("place.claimTitle")}</Text>
                  </View>
                  <Text tone="secondary">
                    {owner.pending
                      ? t("place.claimPending")
                      : t("place.claimBody")}
                  </Text>
                  {owner.pending ? null : (
                    <PillButton
                      label={t("place.claimAction")}
                      icon={Store}
                      kind="quiet"
                      onPress={() =>
                        asMember(() =>
                          router.push({
                            pathname: "/place/claim",
                            params: { placeId: place.id, name: place.name },
                          }),
                        )
                      }
                    />
                  )}
                </Card>
              ) : null}
              <NearbyPlaces
                slug={place.slug}
                point={place.location}
                enabled={!place.savedCopyAt}
              />
              {place.isMine ? null : (
                <PillButton
                  label={t("place.report")}
                  icon={Flag}
                  kind="quiet"
                  onPress={() =>
                    asMember(() =>
                      router.push({
                        pathname: "/place/report",
                        params: { placeId: place.id },
                      }),
                    )
                  }
                />
              )}
            </View>
          </ScrollView>
          <ActionBar>
            <ExternalDirectionsButton
              point={place.location}
              name={place.name}
              label={t("place.directions")}
            />
          </ActionBar>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  bar: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingBottom: space.sm,
  },
  body: { padding: space.gutter, gap: space.lg },
  empty: { flex: 1, justifyContent: "center" },
  block: { gap: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
});

import { isLiquidGlassAvailable } from "expo-glass-effect";
import { router, Stack, useIsFocused, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { type ReactElement, useMemo } from "react";
import { Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ScrollViewMarker } from "react-native-screens/experimental";
import { useTranslations } from "use-intl";
import { useMemberAction } from "@/features/auth/session";
import { isNetworkError } from "@/features/offline/fallback";
import { SavedCopyNotice } from "@/features/offline/saved-copy-notice";
import { NearbyPlaces } from "@/features/places/nearby-places";
import {
  usePlaceBusiness,
  usePlaceDetail,
  usePlaceSave,
} from "@/features/places/place-data";
import {
  HEADER_ROW,
  hasPlacePhoto,
  NO_PHOTO_HERO_HEIGHT,
  PLACE_HERO_HEIGHT,
  PlacePhotos,
} from "@/features/places/place-media";
import {
  PlaceActions,
  PlaceFacts,
  PlaceHeader,
} from "@/features/places/place-sections";
import { PlaceVerification } from "@/features/places/place-verification";
import { ContentHeaderMenu, ContentMenu } from "@/features/safety/content-menu";
import { PillButton } from "@/ui/button";
import { GlyphDisc } from "@/ui/category-badge";
import { DetailChrome, leaveDetail } from "@/ui/detail-chrome";
import { useScrollEdge } from "@/ui/scroll-edge";
import { ErrorStateView, Skeleton, StateView } from "@/ui/states";
import { Card, NavButton } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";

/**
 * A place in full. The photo runs up under the status bar; on iOS the system
 * header floats over it (glass back, the "more" menu), on Android two
 * floating discs do the same.
 */
export default function PlaceScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const t = useTranslations();
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const asMember = useMemberAction();
  const detail = usePlaceDetail(slug);
  const place = detail.data;
  const saved = usePlaceSave({ id: place?.id ?? "", slug });
  const owner = usePlaceBusiness(place?.id ?? "", place);
  const focused = useIsFocused();
  const close = () => leaveDetail("/");
  const hasPhoto = hasPlacePhoto(place);
  // A place with no photo opens on a shorter slot; the skeleton guesses a photo.
  const heroBelow =
    place && !hasPhoto ? NO_PHOTO_HERO_HEIGHT : PLACE_HERO_HEIGHT;
  const heroHeight = PLACE_HERO_HEIGHT + insets.top;
  // Once the hero has scrolled away the page-coloured band takes the status
  // bar; until then its text is white on the photo's dark scrim.
  const edge = useScrollEdge(heroBelow - HEADER_ROW);
  const barStyle: "light" | "dark" =
    (hasPhoto && !edge.scrolled) || scheme === "dark" ? "light" : "dark";
  const barOptions = useMemo(() => ({ statusBarStyle: barStyle }), [barStyle]);
  const target = place
    ? ({ kind: "place", ref: place.slug } as const)
    : undefined;

  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      {Platform.OS === "ios" ? (
        // The Info.plist keeps the status bar view-controller based, so on
        // iOS the native stack's top screen answers for it and React
        // Native's StatusBar never reaches it.
        <Stack.Screen options={barOptions} />
      ) : focused ? (
        <StatusBar style={barStyle} />
      ) : null}
      {Platform.OS === "ios" && target && !place?.isMine ? (
        <ContentHeaderMenu
          target={target}
          onHidden={close}
          overPhoto={hasPhoto && !edge.scrolled}
        />
      ) : null}
      {detail.isPending ? (
        <View>
          <Skeleton height={heroHeight} rounded={0} />
          <View style={styles.body}>
            <Skeleton width="75%" height={32} />
            <Skeleton width="48%" height={30} rounded={radius.pill} />
            <Skeleton height={60} rounded={radius.option} />
            <Skeleton height={80} rounded={radius.card} />
          </View>
        </View>
      ) : !place ? (
        <View style={[styles.empty, { paddingTop: insets.top }]}>
          {isNetworkError(detail.error) ? (
            <ErrorStateView offline onRetry={() => void detail.refetch()} />
          ) : (
            <StateView
              icon="pin"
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
        <HeroScrollMarker>
          <ScrollView
            contentInsetAdjustmentBehavior="never"
            scrollEventThrottle={16}
            onScroll={edge.onScroll}
            contentContainerStyle={{
              paddingLeft: insets.left,
              paddingRight: insets.right,
              paddingBottom: insets.bottom + space.xl,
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
              <PlaceActions
                item={place}
                saved={saved}
                directions={{
                  point: place.location,
                  name: place.name,
                  address: place.address,
                }}
              />
              <PlaceFacts
                place={place}
                contact={owner ?? place.offlineBusiness}
              />
              <PlaceVerification place={place} />
              {owner?.claimable && !owner.claimed ? (
                <Card style={styles.block}>
                  <View style={styles.row}>
                    <GlyphDisc icon="store" tint="brand" />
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
                      icon="store"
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
                  icon="flag"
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
        </HeroScrollMarker>
      )}
      <DetailChrome
        title={place?.name ?? ""}
        scrolled={edge.scrolled}
        fallback="/"
        overPhoto={hasPhoto}
      />
      {Platform.OS === "android" ? (
        <View
          pointerEvents="box-none"
          style={[
            styles.discs,
            {
              top: insets.top + space.xs,
              left: insets.left + space.md,
              right: insets.right + space.md,
            },
          ]}
        >
          <NavButton
            icon="chevronLeft"
            label={t("common.back")}
            onPress={close}
            overPhoto={hasPhoto && !edge.scrolled}
          />
          {target && !place?.isMine ? (
            <ContentMenu
              target={target}
              onHidden={close}
              variant="glass"
              overPhoto={hasPhoto && !edge.scrolled}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const NATIVE_EDGE = Platform.OS === "ios" && isLiquidGlassAvailable();

/**
 * Turns off iOS 26's scroll edge effect on the page's own scroll view. The
 * screen option only reaches a scroll view in the screen's first-descendant
 * chain, which this one is not (the header menu and the loading skeleton
 * come first). Left on, the soft effect hazes the top of the photo and the
 * status bar turns dark over it.
 */
function HeroScrollMarker({ children }: { children: ReactElement }) {
  if (!NATIVE_EDGE) return children;
  return (
    <ScrollViewMarker
      style={styles.screen}
      scrollEdgeEffects={{ top: "hidden", bottom: "hidden" }}
    >
      {children}
    </ScrollViewMarker>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  discs: {
    position: "absolute",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  body: { padding: space.gutter, gap: space.lg },
  empty: { flex: 1, justifyContent: "center" },
  block: { gap: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
});

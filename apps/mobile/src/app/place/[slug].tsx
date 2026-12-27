import { ORPCError } from "@orpc/client";
import { router, Stack, useIsFocused, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useMemo } from "react";
import {
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { useMemberAction } from "@/features/auth/session";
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
import { queryState } from "@/lib/query";
import { PillButton } from "@/ui/button";
import { GlyphDisc } from "@/ui/category-badge";
import {
  DetailChrome,
  leaveDetail,
  useHeaderButtonTint,
} from "@/ui/detail-chrome";
import { RowsSkeleton } from "@/ui/rows-skeleton";
import { useScrollEdge } from "@/ui/scroll-edge";
import { ErrorStateView, Reveal, Skeleton, StateView } from "@/ui/states";
import { Card, NavButton } from "@/ui/surfaces";
import { HeaderScrollMarker } from "@/ui/tab-scroll";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { metrics, radius, space, useTheme } from "@/ui/theme";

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
  // Only a place that is gone reads as missing; any other failure says so.
  const missing =
    (detail.error instanceof ORPCError && detail.error.code === "NOT_FOUND") ||
    (detail.data !== undefined && !detail.data);
  const state = queryState(detail);
  const refresh = (
    <RefreshControl
      refreshing={detail.isRefetching}
      onRefresh={() => void detail.refetch()}
      tintColor={colors.accentInk}
    />
  );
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
  const headerTint = useHeaderButtonTint({
    overPhoto: hasPhoto,
    overPanel: !!place && !hasPhoto,
    scrolled: edge.scrolled,
  });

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
        <ContentHeaderMenu target={target} onHidden={close} tint={headerTint} />
      ) : null}
      {state === "loading" ? (
        <View>
          <Skeleton height={heroHeight} rounded={0} />
          <View style={[styles.body, styles.column]}>
            <Skeleton width="75%" height={SKELETON_TITLE} />
            <Skeleton width="48%" height={SKELETON_TAG} rounded={radius.pill} />
            <Skeleton height={SKELETON_TILES} rounded={radius.option} />
            <RowsSkeleton />
          </View>
        </View>
      ) : !place ? (
        <ScrollView
          refreshControl={refresh}
          contentContainerStyle={[styles.empty, { paddingTop: insets.top }]}
        >
          {missing ? (
            <StateView
              icon="pin"
              title={t("place.missingTitle")}
              body={t("place.missingBody")}
              action={{
                label: t("common.backToMap"),
                icon: "map",
                onPress: close,
              }}
            />
          ) : (
            <ErrorStateView
              error={detail.error}
              offline={state === "offline"}
              onRetry={() => void detail.refetch()}
            />
          )}
        </ScrollView>
      ) : (
        // The page's own scroll view is not in the screen's first-descendant
        // chain (the header menu and the skeleton come first), so the screen
        // option cannot reach it: left on, iOS 26's soft edge effect hazes the
        // top of the photo and turns the status bar dark over it.
        <HeaderScrollMarker bottom="hidden">
          <ScrollView
            contentInsetAdjustmentBehavior="never"
            scrollEventThrottle={16}
            onScroll={edge.onScroll}
            refreshControl={refresh}
            contentContainerStyle={{
              paddingLeft: insets.left,
              paddingRight: insets.right,
              paddingBottom: insets.bottom + space.xl,
            }}
          >
            <Reveal>
              <PlacePhotos place={place} />
              <View style={[styles.body, styles.column]}>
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
                      <GlyphDisc icon="store" size={40} tint="brand" />
                      <Text variant="bodyStrong" style={styles.rowTitle}>
                        {t("place.claimTitle")}
                      </Text>
                      {owner.pending ? (
                        <StatusTag
                          label={t("place.claimPendingTag")}
                          tone="warning"
                          icon="clock"
                        />
                      ) : null}
                    </View>
                    <Text variant="callout" tone="secondary">
                      {owner.pending
                        ? t("place.claimPending")
                        : t("place.claimBody")}
                    </Text>
                    {owner.pending ? null : (
                      <PillButton
                        label={t("place.claimAction")}
                        icon="store"
                        kind="tonal"
                        compact
                        fill={false}
                        testID="place-claim"
                        onPress={() =>
                          asMember(() =>
                            router.push({
                              pathname: "/place/claim",
                              params: {
                                placeId: place.id,
                                name: place.name,
                                icon: place.category.icon,
                                color: place.category.color,
                                category: place.category.name,
                              },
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
                    compact
                    fill={false}
                    testID="place-report"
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
            </Reveal>
          </ScrollView>
        </HeaderScrollMarker>
      )}
      <DetailChrome
        title={place?.name ?? ""}
        scrolled={edge.scrolled}
        fallback="/"
        overPhoto={hasPhoto}
        overPanel={!!place && !hasPhoto}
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

/** The skeleton's blocks, sized like the real title, tag row and action tiles. */
const SKELETON_TITLE = 40;
const SKELETON_TAG = 30;
const SKELETON_TILES = 60;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  discs: {
    position: "absolute",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  body: { padding: space.gutter, gap: space.lg },
  /** Reading width on wide screens; the hero stays edge to edge. */
  column: { width: "100%", maxWidth: metrics.readable, alignSelf: "center" },
  empty: { flexGrow: 1, justifyContent: "center" },
  block: { gap: space.sm + 4 },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm + 4 },
  rowTitle: { flex: 1 },
});

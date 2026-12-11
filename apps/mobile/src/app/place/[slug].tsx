import { router, Stack, useLocalSearchParams } from "expo-router";
import { type ReactNode, useState } from "react";
import { Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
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
  hasPlacePhoto,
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
import { ErrorStateView, Reveal, Skeleton, StateView } from "@/ui/states";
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
  const close = () => router.back();
  const heroHeight = PLACE_HERO_HEIGHT + insets.top;
  // White status bar text while it sits on the photo's dark scrim.
  const [onPhoto, setOnPhoto] = useState(true);
  const hasPhoto = hasPlacePhoto(place);
  // The first content fades in only when it replaces the skeleton.
  const [loadedLate] = useState(detail.isPending);
  const target = place
    ? ({ kind: "place", ref: place.slug } as const)
    : undefined;

  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      <Stack.Screen
        options={{
          statusBarStyle:
            (hasPhoto && onPhoto) || scheme === "dark" ? "light" : "dark",
        }}
      />
      {Platform.OS === "ios" && target && !place?.isMine ? (
        <ContentHeaderMenu target={target} onHidden={close} />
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
        <Content reveal={loadedLate}>
          <ScrollView
            contentInsetAdjustmentBehavior="never"
            scrollEventThrottle={64}
            onScroll={(event) => {
              const next =
                event.nativeEvent.contentOffset.y <
                heroHeight - insets.top - space.xxl;
              if (next !== onPhoto) setOnPhoto(next);
            }}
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
        </Content>
      )}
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
          />
          {target && !place?.isMine ? (
            <ContentMenu target={target} onHidden={close} variant="glass" />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function Content({
  reveal,
  children,
}: {
  reveal: boolean;
  children: ReactNode;
}) {
  return reveal ? (
    <Reveal style={styles.screen}>{children}</Reveal>
  ) : (
    <View style={styles.screen}>{children}</View>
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

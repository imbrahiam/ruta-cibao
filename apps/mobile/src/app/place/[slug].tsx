import { router, Stack, useLocalSearchParams } from "expo-router";
import { Flag, MapPin, Store } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Animated, {
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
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
import { PLACE_HERO_HEIGHT, PlacePhotos } from "@/features/places/place-media";
import {
  PlaceActions,
  PlaceFacts,
  PlaceHeader,
} from "@/features/places/place-sections";
import { PlaceVerification } from "@/features/places/place-verification";
import { ContentHeaderMenu } from "@/features/safety/content-menu";
import { Button } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { EmptyState, Skeleton } from "@/ui/states";
import { Card } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";

export default function PlaceScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const t = useTranslations("place");
  const tc = useTranslations("common");
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y);
  });
  const topBarStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      scrollY.get(),
      [PLACE_HERO_HEIGHT - 160, PLACE_HERO_HEIGHT - 100],
      [0, 1],
      "clamp",
    ),
  }));
  const asMember = useMemberAction();
  const detail = usePlaceDetail(slug);
  const place = detail.data;
  const saved = usePlaceSave({ id: place?.id ?? "", slug });
  const owner = usePlaceBusiness(place?.id ?? "", place);
  if (detail.isPending) return <PlaceSkeleton />;
  if (!place) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ title: "" }} />
        <EmptyState
          icon={MapPin}
          tone="danger"
          title={t("missingTitle")}
          body={t("missingBody")}
          action={{ label: tc("retry"), onPress: () => detail.refetch() }}
        />
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          headerShown: true,
          headerTransparent: true,
          title: "",
          headerBackButtonDisplayMode: "minimal",
          headerShadowVisible: false,
        }}
      />
      {place.isMine ? null : (
        <ContentHeaderMenu
          target={{ kind: "place", ref: place.slug }}
          onHidden={() => router.back()}
        />
      )}
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: insets.bottom + space.xl }}
        showsVerticalScrollIndicator={false}
      >
        <PlacePhotos place={place} />

        <View style={[styles.body, { backgroundColor: colors.background }]}>
          <SavedCopyNotice date={place.savedCopyAt} />
          <PlaceHeader
            name={place.name}
            category={place.category}
            municipality={place.municipality.name}
            trust={place.trust}
          />
          <PlaceActions item={place} point={place.location} saved={saved} />
          <PlaceFacts place={place} contact={owner ?? place.offlineBusiness} />
          <PlaceVerification place={place} />

          {owner?.claimable && !owner.claimed ? (
            <Card style={styles.block}>
              <View style={styles.row}>
                <Icon as={Store} size={20} color="accent" />
                <Text variant="headline">{t("claimTitle")}</Text>
              </View>
              <Text variant="subhead" tone="secondary">
                {owner.pending ? t("claimPending") : t("claimBody")}
              </Text>
              {owner.pending ? null : (
                <Button
                  label={t("claimAction")}
                  variant="secondary"
                  size="md"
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

          {!place.isMine ? (
            <Button
              label={t("report")}
              icon={Flag}
              variant="tertiary"
              size="md"
              onPress={() =>
                asMember(() =>
                  router.push({
                    pathname: "/place/report",
                    params: { placeId: place.id },
                  }),
                )
              }
            />
          ) : null}
        </View>
      </Animated.ScrollView>

      {/* Once the hero has scrolled away, a bar behind the status bar and the
          floating buttons keeps the text from running under the clock. */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.topBar,
          {
            height: insets.top + space.sm * 2 + 44,
            backgroundColor: colors.background,
            borderBottomColor: colors.separator,
          },
          topBarStyle,
        ]}
      />
    </View>
  );
}

function PlaceSkeleton() {
  const { colors } = useTheme();
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <Skeleton height={PLACE_HERO_HEIGHT} rounded={0} />
      <View style={[styles.body, { gap: space.md }]}>
        <Skeleton width="75%" height={30} />
        <Skeleton width="45%" height={16} />
        <View style={styles.actions}>
          {[0, 1, 2, 3].map((key) => (
            <View key={key} style={styles.flex}>
              <Skeleton height={64} rounded={radius.card} />
            </View>
          ))}
        </View>
        <Skeleton height={80} rounded={radius.card} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, justifyContent: "center" },
  flex: { flex: 1 },
  body: {
    marginTop: -space.lg,
    borderTopLeftRadius: radius.panel,
    borderTopRightRadius: radius.panel,
    borderCurve: "continuous",
    paddingHorizontal: space.md,
    paddingTop: space.lg,
    gap: space.lg,
  },
  actions: { flexDirection: "row", gap: space.sm },
  block: { gap: space.sm + 2 },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});

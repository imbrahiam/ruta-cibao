import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router, Stack, useLocalSearchParams } from "expo-router";
import {
  Bookmark,
  BookmarkCheck,
  CircleCheck,
  CircleHelp,
  Clock,
  Flag,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Share2,
  ShieldCheck,
  Store,
} from "lucide-react-native";
import { useState } from "react";
import {
  FlatList,
  Linking,
  Share,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { useMemberAction } from "@/features/auth/session";
import { useExternalDirections } from "@/features/map/external-directions";
import { focusOnMap } from "@/features/map/focus";
import { SavedCopyNotice } from "@/features/offline/saved-copy-notice";
import { NearbyPlaces } from "@/features/places/nearby-places";
import { usePlaceDetail, usePlaceSave } from "@/features/places/place-data";
import { PlaceVerification } from "@/features/places/place-verification";
import { ContentHeaderMenu } from "@/features/safety/content-menu";
import { orpc } from "@/lib/api";
import { API_ORIGIN } from "@/lib/config";
import { mediaUrl } from "@/lib/ids";
import { shareUrl } from "@/lib/share";
import { Button } from "@/ui/button";
import { CategoryBadge } from "@/ui/category-badge";
import { Facts, townFact } from "@/ui/facts";
import { categoryIcon, Icon } from "@/ui/icon";
import { haptic, PressableScale } from "@/ui/pressable";
import { EmptyState, Skeleton } from "@/ui/states";
import { Card } from "@/ui/surfaces";
import { Badge, type BadgeTone } from "@/ui/tags";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";

const HERO = 340;

const TRUST: Record<string, { tone: BadgeTone; icon: typeof ShieldCheck }> = {
  established: { tone: "success", icon: ShieldCheck },
  confirmed: { tone: "success", icon: CircleCheck },
  new: { tone: "accent", icon: MapPin },
  doubted: { tone: "warning", icon: CircleHelp },
};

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
      [HERO - 160, HERO - 100],
      [0, 1],
      "clamp",
    ),
  }));
  const toast = useToast();
  const asMember = useMemberAction();
  const openDirections = useExternalDirections();
  const detail = usePlaceDetail(slug);
  const place = detail.data;
  const saved = usePlaceSave({ id: place?.id ?? "", slug });
  const business = useQuery({
    ...orpc.businesses.claimState.queryOptions({
      input: { placeId: place?.id ?? "" },
    }),
    enabled: Boolean(place) && !detail.data?.savedCopyAt,
  });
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

  const photos = [place.imageUrl, ...place.photos]
    .filter((url): url is string => Boolean(url))
    .filter((url, index, all) => all.indexOf(url) === index)
    .map((url) => mediaUrl(url, API_ORIGIN));
  const trust = place.trust ? TRUST[place.trust.state] : undefined;
  const owner =
    business.data ??
    (place.offlineBusiness
      ? {
          ...place.offlineBusiness,
          claimable: false,
          pending: false,
        }
      : undefined);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {/* The system header, transparent over the photo: its back button and
          menu are the platform's own (Liquid Glass on iOS 26). */}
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
        <Hero
          photos={photos}
          thumbnailUrl={"thumbnailUrl" in place ? place.thumbnailUrl : null}
          thumbnailSource={
            "thumbnailSource" in place ? place.thumbnailSource : null
          }
          thumbnailAttribution={
            "thumbnailAttribution" in place ? place.thumbnailAttribution : null
          }
          icon={place.category.icon}
          color={place.category.color}
        />

        <View style={[styles.body, { backgroundColor: colors.background }]}>
          <SavedCopyNotice date={detail.data?.savedCopyAt} />
          <View style={styles.titleBlock}>
            <Text
              variant="title1"
              accessibilityRole="header"
              testID="place-name"
            >
              {place.name}
            </Text>
            <View style={styles.meta}>
              <CategoryBadge
                icon={place.category.icon}
                color={place.category.color}
                size={22}
              />
              <Facts
                facts={[
                  { text: place.category.name },
                  townFact(place.municipality.name),
                ]}
              />
            </View>
            {place.trust && trust ? (
              <Badge
                label={t(`trust.${place.trust.state}`)}
                tone={trust.tone}
                icon={trust.icon}
              />
            ) : null}
          </View>

          <View style={styles.actions}>
            <Action
              icon={Navigation}
              label={t("directions")}
              onPress={() =>
                openDirections(place.location, place.name, t("directions"))
              }
              primary
            />
            <Action
              icon={saved.selected ? BookmarkCheck : Bookmark}
              label={saved.selected ? t("savedLabel") : t("save")}
              selected={saved.selected}
              testID="place-save"
              onPress={saved.toggle}
            />
            <Action
              icon={Share2}
              label={tc("share")}
              onPress={() =>
                void Share.share({
                  title: place.name,
                  message: `${place.name}\n${shareUrl({ kind: "place", ref: place.slug })}`,
                }).catch(() =>
                  toast.show({ title: tc("errorTitle"), tone: "error" }),
                )
              }
            />
            <Action
              icon={MapIcon}
              label={t("onMap")}
              onPress={() => {
                focusOnMap("place", place.slug);
                router.dismissTo("/");
              }}
            />
          </View>

          {place.description ? (
            <Text variant="body" tone="secondary" style={styles.paragraph}>
              {place.description}
            </Text>
          ) : null}

          {place.address ||
          owner?.openingHours ||
          owner?.contactPhone ||
          owner?.whatsapp ? (
            <Card padded={false}>
              {place.address ? (
                <InfoRow
                  icon={MapPin}
                  label={t("address")}
                  value={place.address}
                />
              ) : null}
              {owner?.openingHours ? (
                <InfoRow
                  icon={Clock}
                  label={t("hours")}
                  value={owner.openingHours}
                />
              ) : null}
              {owner?.contactPhone ? (
                <InfoRow
                  icon={Phone}
                  label={t("call")}
                  value={owner.contactPhone}
                  onPress={() => Linking.openURL(`tel:${owner.contactPhone}`)}
                />
              ) : null}
              {owner?.whatsapp ? (
                <InfoRow
                  icon={MessageCircle}
                  label={t("whatsapp")}
                  value={owner.whatsapp}
                  onPress={() =>
                    Linking.openURL(
                      `https://wa.me/${owner.whatsapp?.replace(/\D/g, "")}`,
                    )
                  }
                />
              ) : null}
            </Card>
          ) : null}

          {!place.savedCopyAt && !place.isMine && place.trust ? (
            <PlaceVerification place={{ ...place, trust: place.trust }} />
          ) : null}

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

function Hero({
  photos,
  icon,
  color,
  thumbnailUrl,
  thumbnailSource,
  thumbnailAttribution,
}: {
  photos: string[];
  icon: string;
  color: string;
  thumbnailUrl?: string | null;
  thumbnailSource?: "app" | "google" | null;
  thumbnailAttribution?: string | null;
}) {
  const { width } = useWindowDimensions();
  const { colors, scheme } = useTheme();
  const t = useTranslations("place");
  const [page, setPage] = useState(0);
  const [failedThumbnail, setFailedThumbnail] = useState<string | null>(null);
  const thumbnail = thumbnailUrl ? mediaUrl(thumbnailUrl, API_ORIGIN) : null;

  if (photos.length === 0 && thumbnail && failedThumbnail !== thumbnail) {
    return (
      <View style={styles.hero}>
        <Image
          source={thumbnail}
          recyclingKey={thumbnail}
          contentFit="cover"
          transition={200}
          style={{ width, height: HERO, backgroundColor: colors.fill }}
          accessibilityIgnoresInvertColors
          onError={() => setFailedThumbnail(thumbnail)}
        />
        {thumbnailSource === "google" ? (
          <View
            style={{
              position: "absolute",
              left: space.md,
              right: space.md,
              bottom: space.xl + space.sm,
              alignItems: "flex-start",
            }}
          >
            <Text
              variant="caption"
              style={{
                color: "#FFFFFF",
                backgroundColor: "rgba(0,0,0,0.7)",
                paddingHorizontal: space.sm,
                paddingVertical: space.xs,
                borderRadius: radius.sm,
                overflow: "hidden",
              }}
            >
              {thumbnailAttribution
                ? `${t("googlePhoto")}, ${thumbnailAttribution}`
                : t("googlePhoto")}
            </Text>
          </View>
        ) : null}
      </View>
    );
  }

  if (photos.length === 0) {
    // No photo yet: a wash of the category's colour with its glyph.
    return (
      <View
        style={[
          styles.hero,
          styles.heroEmpty,
          {
            backgroundColor: `${color}${scheme === "dark" ? "40" : "26"}`,
          },
        ]}
      >
        <View
          style={[
            styles.heroIcon,
            { backgroundColor: color, borderColor: colors.background },
          ]}
        >
          <Icon
            as={categoryIcon(icon)}
            size={40}
            color={colors.onStatus}
            strokeWidth={2}
          />
        </View>
        <Text variant="footnote" tone="secondary">
          {t("noPhotos")}
        </Text>
      </View>
    );
  }
  return (
    <View style={styles.hero}>
      <FlatList
        data={photos}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(url) => url}
        onMomentumScrollEnd={(event) =>
          setPage(Math.round(event.nativeEvent.contentOffset.x / width))
        }
        renderItem={({ item }) => (
          <Image
            source={item}
            contentFit="cover"
            transition={200}
            style={{ width, height: HERO, backgroundColor: colors.fill }}
            accessibilityIgnoresInvertColors
          />
        )}
      />
      {photos.length > 1 ? (
        <View style={styles.pager}>
          <Text variant="caption" weight="600" style={styles.pagerText} tabular>
            {page + 1} / {photos.length}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function Action({
  icon,
  label,
  onPress,
  primary,
  selected,
  testID,
}: {
  icon: typeof Navigation;
  label: string;
  onPress: () => void;
  primary?: boolean;
  selected?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <PressableScale
      testID={testID}
      containerStyle={styles.flex}
      onPress={onPress}
      haptic="light"
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      style={[
        styles.action,
        {
          backgroundColor: primary
            ? colors.accent
            : selected
              ? colors.accentSoft
              : colors.surface,
          borderColor: colors.hairline,
        },
      ]}
    >
      <Icon as={icon} size={21} color={primary ? "onAccent" : "accent"} />
      <Text
        variant="caption"
        weight="600"
        tone={primary ? "onAccent" : "accent"}
        numberOfLines={1}
      >
        {label}
      </Text>
    </PressableScale>
  );
}

function InfoRow({
  icon,
  label,
  value,
  onPress,
}: {
  icon: typeof Navigation;
  label: string;
  value: string;
  onPress?: () => void;
}) {
  const content = (
    <View style={styles.info}>
      <Icon as={icon} size={19} color="textSecondary" />
      <View style={styles.flex}>
        <Text variant="footnote" tone="tertiary">
          {label}
        </Text>
        <Text tone={onPress ? "accent" : "primary"}>{value}</Text>
      </View>
    </View>
  );
  if (!onPress) return content;
  return (
    <PressableScale
      onPress={() => {
        haptic("light");
        onPress();
      }}
      scaleTo={0.985}
      accessibilityRole="link"
      accessibilityLabel={`${label}: ${value}`}
    >
      {content}
    </PressableScale>
  );
}

function PlaceSkeleton() {
  const { colors } = useTheme();
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <Skeleton height={HERO} rounded={0} />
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
  hero: { height: HERO },
  heroEmpty: { alignItems: "center", justifyContent: "center", gap: space.md },
  heroIcon: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  pager: {
    position: "absolute",
    right: space.md,
    bottom: space.xl + space.md,
    backgroundColor: "rgba(18,18,17,0.6)",
    borderRadius: radius.pill,
    paddingHorizontal: space.sm + 2,
    paddingVertical: 3,
  },
  pagerText: { color: "#FFFFFF" },
  body: {
    marginTop: -space.lg,
    borderTopLeftRadius: radius.panel,
    borderTopRightRadius: radius.panel,
    borderCurve: "continuous",
    paddingHorizontal: space.md,
    paddingTop: space.lg,
    gap: space.lg,
  },
  titleBlock: { gap: space.sm },
  meta: { flexDirection: "row", alignItems: "center", gap: space.sm },
  actions: { flexDirection: "row", gap: space.sm },
  action: {
    minHeight: 64,
    borderRadius: radius.card,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: 4,
  },
  paragraph: { lineHeight: 24 },
  info: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md - 4,
    paddingHorizontal: space.md,
    paddingVertical: space.sm + 4,
  },
  block: { gap: space.sm + 2 },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  floating: { position: "absolute", left: space.md },
  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  floatingEnd: { position: "absolute", right: space.md },
});

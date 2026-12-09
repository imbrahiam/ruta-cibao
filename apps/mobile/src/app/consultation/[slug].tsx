import { ORPCError } from "@orpc/client";
import { useQuery } from "@tanstack/react-query";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { MessageSquareText, PenLine } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import {
  Platform,
  RefreshControl,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import MapView, { Marker } from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { CommentThread } from "@/features/comments/comment-thread";
import { ConsultationPhotos } from "@/features/consultations/consultation-photos";
import { OfficialReplies } from "@/features/consultations/official-replies";
import { PostActions } from "@/features/consultations/post-actions";
import { PublicProfileButton } from "@/features/consultations/public-profile-button";
import { shareConsultation } from "@/features/consultations/share";
import { STATUS_STYLE } from "@/features/consultations/status";
import { useSupport } from "@/features/consultations/support";
import { basemapProps } from "@/features/map/basemap";
import { regionAt } from "@/features/map/geometry";
import { isNetworkError } from "@/features/offline/fallback";
import { ContentHeaderMenu } from "@/features/safety/content-menu";
import { useStaffRole } from "@/features/staff/step-up";
import { useAgo } from "@/i18n/ago";
import { orpc } from "@/lib/api";
import { Facts, timeFact, townFact } from "@/ui/facts";
import { categoryIcon, Icon } from "@/ui/icon";
import { PersonAvatar } from "@/ui/people";
import { usePhotoViewer } from "@/ui/photo-viewer";
import { PressableScale } from "@/ui/pressable";
import { ErrorStateView, Skeleton, StateView } from "@/ui/states";
import { Card } from "@/ui/surfaces";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";

const MAP_HEIGHT = 180;
const BAR_HEIGHT = 56;

export default function ConsultationScreen() {
  const { slug, official } = useLocalSearchParams<{
    slug: string;
    official?: string;
  }>();
  const t = useTranslations("consultations");
  const tc = useTranslations("common");
  const tm = useTranslations("comments");
  const tt = useTranslations("traffic");
  const tg = useTranslations("gestion");
  const tcontribute = useTranslations("contribute");
  const ago = useAgo();
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { signedIn } = useMe();
  const staffRole = useStaffRole();
  const isStaff = staffRole !== null;
  const { toggle } = useSupport();
  const photos = usePhotoViewer();
  const detail = useQuery(
    orpc.consultations.detail.queryOptions({ input: { slug } }),
  );
  const data = detail.data;

  // Opened from a reply notice: land on the official replies.
  const scroller = useRef<ScrollViewInstance>(null);
  const [repliesAt, setRepliesAt] = useState<number | null>(null);
  const scrolled = useRef(false);
  useEffect(() => {
    if (official !== "1" || repliesAt === null || scrolled.current) return;
    scrolled.current = true;
    scroller.current?.scrollTo({
      y: Math.max(repliesAt - 12, 0),
      animated: true,
    });
  }, [official, repliesAt]);

  if (detail.isPending) {
    return (
      <View
        style={[
          styles.screen,
          styles.pad,
          { backgroundColor: colors.background },
        ]}
      >
        <Stack.Screen options={{ title: "" }} />
        <View style={styles.byline}>
          <Skeleton width={40} height={40} rounded={20} />
          <View style={styles.flex}>
            <Skeleton width="40%" height={16} />
          </View>
        </View>
        <Skeleton width="80%" height={30} />
        <Skeleton height={120} rounded={radius.card} />
      </View>
    );
  }
  if (!data) {
    const missing =
      detail.error instanceof ORPCError && detail.error.code === "NOT_FOUND";
    return (
      <View
        style={[
          styles.screen,
          styles.center,
          { backgroundColor: colors.background },
        ]}
      >
        <Stack.Screen options={{ title: "" }} />
        {missing ? (
          <StateView icon={MessageSquareText} title={t("missing")} />
        ) : (
          <ErrorStateView
            offline={isNetworkError(detail.error)}
            onRetry={() => void detail.refetch()}
          />
        )}
      </View>
    );
  }

  const status = STATUS_STYLE[data.status];
  const published = data.publicationStatus === "published";
  const canReply = published || isStaff;
  const replies = data.responseCount;

  const openReply = (asOfficial: boolean) =>
    router.push({
      pathname: "/consultation/reply",
      params: {
        id: data.id,
        slug: data.slug,
        title: data.title,
        ...(asOfficial ? { official: "1" } : {}),
      },
    });
  const reply = () => {
    if (!signedIn) {
      router.push("/sign-in");
      return;
    }
    openReply(isStaff);
  };

  const share = () => void shareConsultation(data.slug);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ title: "" }} />
      {published ? (
        data.isMine ? (
          <Stack.Toolbar placement="right">
            <Stack.Toolbar.Button
              icon={Platform.OS === "ios" ? "square.and.arrow.up" : undefined}
              accessibilityLabel={tc("share")}
              onPress={share}
            >
              {tc("share")}
            </Stack.Toolbar.Button>
          </Stack.Toolbar>
        ) : (
          <ContentHeaderMenu
            target={{ kind: "consultation", ref: data.slug }}
            onShare={share}
            onHidden={() => router.back()}
          />
        )
      ) : null}
      <ScrollView
        ref={scroller}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={
          <RefreshControl
            refreshing={detail.isRefetching}
            onRefresh={() => void detail.refetch()}
          />
        }
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + BAR_HEIGHT + space.xl },
        ]}
      >
        <View style={styles.inset}>
          <View style={styles.byline}>
            <PublicProfileButton
              id={data.id}
              name={data.openedBy}
              image={data.openedByImage}
            >
              <PersonAvatar
                name={data.openedBy}
                image={data.openedByImage}
                size={44}
              />
            </PublicProfileButton>
            <View style={styles.flex}>
              <Text variant="bodyStrong" numberOfLines={1}>
                {data.isMine ? t("you") : (data.openedBy ?? tt("resident"))}
              </Text>
              <Facts
                facts={[
                  townFact(data.municipalityName),
                  timeFact(ago(data.createdAt)),
                ]}
              />
            </View>
          </View>
          <Text variant="title1" accessibilityRole="header">
            {data.title}
          </Text>
          <Text style={styles.body}>{data.body}</Text>
          <View style={styles.facts}>
            <View style={styles.category}>
              <Icon
                as={categoryIcon(data.categoryIcon)}
                size={16}
                color="textSecondary"
              />
              <Text variant="callout" tone="secondary">
                {data.categoryName}
              </Text>
            </View>
            <StatusTag
              label={t(`statusLabel.${data.status}`)}
              tone={status.tone}
              icon={status.icon}
            />
          </View>
        </View>

        {data.photos && data.photos.length > 0 ? (
          <ConsultationPhotos photos={data.photos} onOpen={photos.open} />
        ) : null}

        {data.location ? (
          <View style={styles.map}>
            <MapView
              style={StyleSheet.absoluteFill}
              {...basemapProps(scheme)}
              initialRegion={regionAt(
                [data.location.lng, data.location.lat],
                15.5,
                width - space.gutter * 2,
                MAP_HEIGHT,
              )}
              scrollEnabled={false}
              zoomEnabled={false}
              rotateEnabled={false}
              pitchEnabled={false}
              showsCompass={false}
              showsBuildings={false}
              toolbarEnabled={false}
              loadingEnabled
              loadingBackgroundColor={colors.background}
            >
              <Marker
                coordinate={{
                  longitude: data.location.lng,
                  latitude: data.location.lat,
                }}
                anchor={{ x: 0.5, y: 0.5 }}
                tracksViewChanges={false}
              >
                <View
                  style={[
                    styles.caseDot,
                    {
                      backgroundColor: colors.pin,
                      borderColor: colors.background,
                    },
                  ]}
                />
              </Marker>
            </MapView>
          </View>
        ) : null}

        <View style={styles.inset}>
          {published ? (
            <PostActions
              id={data.id}
              slug={data.slug}
              supported={data.supported}
              supportCount={data.supportCount}
              replies={replies}
              onSupport={() => toggle(data)}
              onReply={reply}
              isMine
            />
          ) : (
            <Card testID="consultation-publication-notice">
              <Text variant="callout" tone="secondary">
                {tcontribute("reviewNote")}
              </Text>
            </Card>
          )}
        </View>

        {data.responses.length > 0 ? (
          <View
            style={styles.inset}
            onLayout={(event) => setRepliesAt(event.nativeEvent.layout.y)}
          >
            <OfficialReplies replies={data.responses} />
          </View>
        ) : null}

        {published ? (
          <View style={styles.inset}>
            <CommentThread
              slug={data.slug}
              official={data.responses.length > 0}
            />
          </View>
        ) : null}
      </ScrollView>

      {canReply ? (
        <View
          style={[
            styles.barWrap,
            {
              paddingBottom: insets.bottom + space.sm,
              backgroundColor: colors.background,
            },
          ]}
        >
          <PressableScale
            onPress={reply}
            haptic="light"
            accessibilityRole="button"
            accessibilityLabel={isStaff ? tg("replyTitle") : tm("placeholder")}
            style={[
              styles.bar,
              { backgroundColor: colors.card, borderColor: colors.line },
            ]}
            testID="consultation-reply"
          >
            <Icon as={PenLine} size={18} color="textSecondary" />
            <Text tone="secondary" numberOfLines={1} style={styles.flex}>
              {isStaff ? tg("replyTitle") : tm("placeholder")}
            </Text>
          </PressableScale>
        </View>
      ) : null}
      {photos.viewer}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { justifyContent: "center" },
  pad: { padding: space.gutter, gap: space.md, paddingTop: 120 },
  flex: { flex: 1 },
  content: { gap: space.lg },
  inset: { paddingHorizontal: space.gutter, gap: space.md },
  byline: { flexDirection: "row", alignItems: "center", gap: 12 },
  body: { lineHeight: 25 },
  facts: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: space.sm + 4,
  },
  category: { flexDirection: "row", alignItems: "center", gap: 6 },
  caseDot: { width: 18, height: 18, borderRadius: 9, borderWidth: 3 },
  map: {
    height: MAP_HEIGHT,
    marginHorizontal: space.gutter,
    borderRadius: radius.card,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  barWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: space.gutter,
    paddingTop: space.sm,
  },
  bar: {
    minHeight: BAR_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 18,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
});

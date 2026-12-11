import { ORPCError } from "@orpc/client";
import { useQuery } from "@tanstack/react-query";
import { router, Stack, useLocalSearchParams } from "expo-router";
import {
  ChevronLeft,
  Heart,
  HeartHandshake,
  MapPin,
  MessageSquareText,
  PenLine,
  Share2,
} from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import {
  RefreshControl,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import MapView, { Marker } from "react-native-maps";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFormatter, useTranslations } from "use-intl";
import { useMemberAction } from "@/features/auth/session";
import { CommentThread } from "@/features/comments/comment-thread";
import { ConsultationPhotos } from "@/features/consultations/consultation-photos";
import { OfficialReplies } from "@/features/consultations/official-replies";
import { PublicProfileButton } from "@/features/consultations/public-profile-button";
import { shareConsultation } from "@/features/consultations/share";
import {
  type ConsultationStatus,
  STATUS_STYLE,
} from "@/features/consultations/status";
import { useSupport } from "@/features/consultations/support";
import { basemapProps } from "@/features/map/basemap";
import { regionAt } from "@/features/map/geometry";
import { isNetworkError } from "@/features/offline/fallback";
import { ContentMenu } from "@/features/safety/content-menu";
import { useStaffRole } from "@/features/staff/step-up";
import { useAgo } from "@/i18n/ago";
import { orpc } from "@/lib/api";
import { ACTION_BAR_SPACE, ActionBar, PillButton } from "@/ui/button";
import { GlyphDisc } from "@/ui/category-badge";
import { categoryIcon, Icon } from "@/ui/icon";
import { GroupHeader, Row, RowGroup } from "@/ui/list";
import { PersonAvatar } from "@/ui/people";
import { usePhotoViewer } from "@/ui/photo-viewer";
import { ErrorStateView, Skeleton, StateView } from "@/ui/states";
import { Card, IconButton } from "@/ui/surfaces";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { metrics, radius, space, useTheme } from "@/ui/theme";

const MAP_HEIGHT = 180;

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
  const tp = useTranslations("contribute");
  const format = useFormatter();
  const ago = useAgo();
  const reduced = useReducedMotion();
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const asMember = useMemberAction();
  const isStaff = useStaffRole() !== null;
  const { toggle, pending } = useSupport();
  const photos = usePhotoViewer();
  const detail = useQuery(
    orpc.consultations.detail.queryOptions({ input: { slug } }),
  );
  const data = detail.data;
  const published = data?.publicationStatus === "published";
  const back = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/consultations");
  };

  const scroller = useRef<ScrollViewInstance>(null);
  const [repliesAt, setRepliesAt] = useState<number | null>(null);
  const scrolled = useRef(false);
  useEffect(() => {
    if (official !== "1" || repliesAt === null || scrolled.current) return;
    scrolled.current = true;
    scroller.current?.scrollTo({
      y: Math.max(repliesAt - space.sm, 0),
      animated: !reduced,
    });
  }, [official, repliesAt, reduced]);

  const share = () => {
    if (data) void shareConsultation(data.slug);
  };
  const reply = () => {
    if (!data) return;
    asMember(() =>
      router.push({
        pathname: "/consultation/reply",
        params: {
          id: data.id,
          slug: data.slug,
          title: data.title,
          ...(isStaff ? { official: "1" } : {}),
        },
      }),
    );
  };

  const missing =
    detail.error instanceof ORPCError && detail.error.code === "NOT_FOUND";
  const horizontal = {
    paddingLeft: insets.left + space.gutter,
    paddingRight: insets.right + space.gutter,
  };
  const paddingBottom =
    insets.bottom + (published ? ACTION_BAR_SPACE + 52 + space.sm : space.xl);

  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View
        style={[styles.nav, horizontal, { paddingTop: insets.top + space.sm }]}
      >
        <IconButton
          icon={ChevronLeft}
          label={tc("back")}
          onPress={back}
          variant="glass"
        />
        {published && data && !data.isMine ? (
          <ContentMenu
            target={{ kind: "consultation", ref: data.slug }}
            onHidden={back}
            variant="glass"
          />
        ) : null}
      </View>
      {data ? (
        <ScrollView
          ref={scroller}
          contentInsetAdjustmentBehavior="never"
          refreshControl={
            <RefreshControl
              refreshing={detail.isRefetching}
              onRefresh={() => void detail.refetch()}
              tintColor={colors.accentInk}
            />
          }
          contentContainerStyle={[styles.content, { paddingBottom }]}
        >
          <View style={horizontal}>
            <View style={[styles.column, styles.intro]}>
              <GlyphDisc
                icon={categoryIcon(data.categoryIcon)}
                size={48}
                tint="brand"
              />
              <Text variant="headline" accessibilityRole="header">
                {data.title}
              </Text>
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
                <View style={styles.bylineText}>
                  <Text variant="bodyStrong">
                    {data.isMine ? t("you") : (data.openedBy ?? tt("resident"))}
                  </Text>
                  <Text variant="callout" tone="secondary">
                    {ago(data.createdAt)}
                  </Text>
                </View>
              </View>
              <Text variant="lead">{data.body}</Text>
            </View>
          </View>
          {data.photos?.length ? (
            <ConsultationPhotos photos={data.photos} onOpen={photos.open} />
          ) : null}

          <View style={horizontal}>
            <View style={styles.column}>
              <GroupHeader title={t("progress")} first />
              <StatusTimeline
                status={data.status}
                answered={data.responses.some(
                  (response) => response.statusAfter === "answered",
                )}
              />

              <GroupHeader title={t("details")} />
              <RowGroup>
                <Row
                  icon={MapPin}
                  title={t("municipality")}
                  subtitle={data.municipalityName}
                />
                <Row
                  icon={categoryIcon(data.categoryIcon)}
                  title={t("category")}
                  subtitle={data.categoryName}
                />
                <View
                  style={styles.supportFigure}
                  accessible
                  accessibilityLabel={t("supports", {
                    count: data.supportCount,
                  })}
                >
                  <Icon as={HeartHandshake} size={24} color="accentInk" />
                  <Text variant="figure" numberOfLines={1}>
                    {format.number(data.supportCount)}
                  </Text>
                  <Text variant="callout" tone="secondary">
                    {t("supportLabel")}
                  </Text>
                </View>
              </RowGroup>

              {data.location ? (
                <View style={styles.map} pointerEvents="none">
                  <MapView
                    style={StyleSheet.absoluteFill}
                    {...basemapProps(scheme)}
                    initialRegion={regionAt(
                      [data.location.lng, data.location.lat],
                      15.5,
                      Math.min(
                        metrics.readable,
                        width - insets.left - insets.right - space.gutter * 2,
                      ),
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
                    loadingBackgroundColor={colors.page}
                  >
                    <Marker
                      coordinate={{
                        longitude: data.location.lng,
                        latitude: data.location.lat,
                      }}
                      pinColor={colors.pin}
                      tracksViewChanges={false}
                    />
                  </MapView>
                </View>
              ) : null}

              {!published ? (
                <Card
                  style={styles.notice}
                  testID="consultation-publication-notice"
                >
                  <Text variant="callout" tone="secondary">
                    {tp("reviewNote")}
                  </Text>
                </Card>
              ) : null}
            </View>
          </View>

          {data.responses.length > 0 ? (
            <View
              style={horizontal}
              onLayout={(event) => setRepliesAt(event.nativeEvent.layout.y)}
            >
              <View style={styles.column}>
                <OfficialReplies replies={data.responses} />
              </View>
            </View>
          ) : null}

          {published || isStaff ? (
            <View style={horizontal}>
              <View style={[styles.column, styles.discussion]}>
                {published ? (
                  <CommentThread
                    key={data.slug}
                    slug={data.slug}
                    official={data.responses.length > 0}
                  />
                ) : null}
                <PillButton
                  icon={PenLine}
                  kind="tonal"
                  fill={false}
                  label={isStaff ? tg("replyTitle") : tm("replyTitle")}
                  onPress={reply}
                  testID="consultation-reply"
                />
              </View>
            </View>
          ) : null}
        </ScrollView>
      ) : detail.isPending ? (
        <View style={[styles.loading, horizontal]}>
          <View style={[styles.column, styles.intro]}>
            <Skeleton width={48} height={48} rounded={radius.pill} />
            <Skeleton width="85%" height={40} />
            <Skeleton width="44%" height={20} />
            <Skeleton height={112} rounded={radius.card} />
          </View>
        </View>
      ) : (
        <View style={styles.center}>
          {missing ? (
            <StateView icon={MessageSquareText} title={t("missing")} />
          ) : (
            <ErrorStateView
              offline={isNetworkError(detail.error)}
              onRetry={() => void detail.refetch()}
            />
          )}
        </View>
      )}
      {photos.viewer}
      {published && data ? (
        <ActionBar
          secondary={
            <PillButton
              icon={Share2}
              kind="quiet"
              label={tc("share")}
              onPress={share}
            />
          }
        >
          <View
            style={[
              styles.supportButton,
              {
                borderColor: data.supported ? colors.accentInk : "transparent",
              },
            ]}
          >
            <PillButton
              icon={Heart}
              label={data.supported ? t("supported") : t("support")}
              kind={data.supported ? "tonal" : "ink"}
              accessibilityHint={t("supports", { count: data.supportCount })}
              disabled={pending}
              onPress={() => toggle(data)}
              testID="post-support"
            />
          </View>
        </ActionBar>
      ) : null}
    </View>
  );
}

function StatusTimeline({
  status,
  answered,
}: {
  status: ConsultationStatus;
  answered: boolean;
}) {
  const t = useTranslations("consultations");
  const { colors } = useTheme();
  const steps: ConsultationStatus[] = ["open", "in_review"];
  if (answered || status === "answered") steps.push("answered");
  steps.push(status === "rejected" ? "rejected" : "resolved");
  const style = STATUS_STYLE[status];

  return (
    <Card style={styles.timeline}>
      <View style={styles.currentStatus}>
        <StatusTag
          label={t(`statusLabel.${status}`)}
          tone={style.tone}
          icon={style.icon}
        />
      </View>
      <View style={styles.steps}>
        {steps.map((step) => {
          const active = step === status;
          const label = t(`statusLabel.${step}`);
          return (
            <View
              key={step}
              style={styles.step}
              accessible
              accessibilityLabel={
                active ? t("currentStatus", { status: label }) : label
              }
            >
              <View
                style={[
                  styles.stepIcon,
                  {
                    backgroundColor: active ? colors.brandSoft : colors.paper3,
                  },
                ]}
              >
                <Icon
                  as={STATUS_STYLE[step].icon}
                  size={18}
                  color={active ? "accentInk" : "textSecondary"}
                />
              </View>
              <Text
                variant={active ? "label" : "callout"}
                tone={active ? "accent" : "secondary"}
                align="center"
              >
                {label}
              </Text>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, justifyContent: "center" },
  nav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: space.sm,
  },
  content: { gap: space.lg, paddingTop: space.sm },
  column: { width: "100%", maxWidth: metrics.readable, alignSelf: "center" },
  intro: { gap: space.md },
  byline: { flexDirection: "row", alignItems: "center", gap: space.sm },
  bylineText: { flex: 1 },
  loading: { paddingTop: space.sm },
  timeline: { gap: space.md },
  currentStatus: { alignItems: "flex-start" },
  steps: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  step: { flexGrow: 1, flexBasis: 70, alignItems: "center", gap: space.xs },
  stepIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  supportFigure: { gap: space.xs, alignItems: "flex-start", padding: space.md },
  map: {
    height: MAP_HEIGHT,
    marginTop: space.md,
    borderRadius: radius.card,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  notice: { marginTop: space.md },
  supportButton: { borderRadius: radius.pill, borderWidth: 2 },
  discussion: { gap: space.md, alignItems: "flex-start" },
});

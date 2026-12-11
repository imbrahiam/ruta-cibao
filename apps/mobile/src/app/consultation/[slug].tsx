import { ORPCError } from "@orpc/client";
import { useQuery } from "@tanstack/react-query";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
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
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { useMemberAction } from "@/features/auth/session";
import { CommentThread } from "@/features/comments/comment-thread";
import { ConsultationPhotos } from "@/features/consultations/consultation-photos";
import { OfficialReplies } from "@/features/consultations/official-replies";
import { shareConsultation } from "@/features/consultations/share";
import {
  type ConsultationStatus,
  STATUS_STYLE,
} from "@/features/consultations/status";
import { useSupport } from "@/features/consultations/support";
import { basemapProps } from "@/features/map/basemap";
import { regionAt } from "@/features/map/geometry";
import { ContentHeaderMenu, ContentMenu } from "@/features/safety/content-menu";
import { useStaffRole } from "@/features/staff/step-up";
import { useAgo } from "@/i18n/ago";
import { orpc } from "@/lib/api";
import { ACTION_BAR_SPACE, ActionBar, PillButton } from "@/ui/button";
import { Figure } from "@/ui/figure";
import { categoryIcon, Icon } from "@/ui/icon";
import { GroupHeader } from "@/ui/list";
import { PersonAvatar } from "@/ui/people";
import { usePhotoViewer } from "@/ui/photo-viewer";
import { ScrollEdge, useScrollEdge } from "@/ui/scroll-edge";
import { ErrorStateView, Reveal, Skeleton, StateView } from "@/ui/states";
import { Card, NavButton } from "@/ui/surfaces";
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
  const ago = useAgo();
  const reduced = useReducedMotion();
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const ios = Platform.OS === "ios";
  const { width } = useWindowDimensions();
  const asMember = useMemberAction();
  const isStaff = useStaffRole() !== null;
  const { toggle } = useSupport();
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

  const { scrolled: edgeVisible, onScroll } = useScrollEdge();
  const scroller = useRef<ScrollViewInstance>(null);
  const [repliesAt, setRepliesAt] = useState<number | null>(null);
  const scrolled = useRef(false);
  useEffect(() => {
    if (official !== "1" || repliesAt === null || scrolled.current) return;
    scrolled.current = true;
    // Under the iOS bar the content starts at minus the bar's height.
    const bar = Platform.OS === "ios" ? headerHeight : 0;
    scroller.current?.scrollTo({
      y: Math.max(repliesAt - space.sm, 0) - bar,
      animated: !reduced,
    });
  }, [official, repliesAt, reduced, headerHeight]);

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
    insets.bottom + (published ? ACTION_BAR_SPACE : space.xl);
  // iOS draws the system bar over the page; Android keeps its own row.
  const top = ios ? headerHeight : 0;

  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      {ios && !router.canGoBack() ? (
        // A case opened at the root of a modal stack has no back: it closes.
        <Stack.Screen
          options={{
            headerLeft: () => (
              <NavButton icon="close" label={tc("close")} onPress={back} />
            ),
          }}
        />
      ) : null}
      {ios && published && data ? (
        data.isMine ? (
          <Stack.Toolbar placement="right">
            <Stack.Toolbar.Button
              icon="square.and.arrow.up"
              accessibilityLabel={tc("share")}
              onPress={share}
            />
          </Stack.Toolbar>
        ) : (
          <ContentHeaderMenu
            target={{ kind: "consultation", ref: data.slug }}
            onHidden={back}
            onShare={share}
          />
        )
      ) : null}
      {ios ? null : (
        <View
          style={[
            styles.nav,
            horizontal,
            { paddingTop: insets.top + space.sm },
          ]}
        >
          <NavButton icon="chevronLeft" label={tc("back")} onPress={back} />
          <View style={styles.spacer} />
          {published && data ? (
            <NavButton icon="share" label={tc("share")} onPress={share} />
          ) : null}
          {published && data && !data.isMine ? (
            <ContentMenu
              target={{ kind: "consultation", ref: data.slug }}
              onHidden={back}
              variant="glass"
            />
          ) : null}
        </View>
      )}
      {data ? (
        <Reveal style={styles.screen}>
          <ScrollView
            ref={scroller}
            contentInsetAdjustmentBehavior={ios ? "automatic" : "never"}
            refreshControl={
              <RefreshControl
                refreshing={detail.isRefetching}
                onRefresh={() => void detail.refetch()}
                tintColor={colors.accentInk}
              />
            }
            contentContainerStyle={[styles.content, { paddingBottom }]}
            onScroll={onScroll}
            scrollEventThrottle={16}
          >
            <View style={horizontal}>
              <View style={[styles.column, styles.intro]}>
                <Text variant="headline" accessibilityRole="header">
                  {data.title}
                </Text>
                <View style={styles.byline}>
                  <PersonAvatar
                    name={data.openedBy}
                    image={data.openedByImage}
                    size={44}
                  />
                  <View style={styles.bylineText}>
                    <Text variant="bodyStrong" numberOfLines={1}>
                      {data.isMine
                        ? t("you")
                        : (data.openedBy ?? tt("resident"))}
                    </Text>
                    <Text variant="callout" tone="secondary" numberOfLines={1}>
                      {`${data.municipalityName}, ${ago(data.createdAt)}`}
                    </Text>
                  </View>
                  <StatusTag
                    label={data.categoryName}
                    icon={categoryIcon(data.categoryIcon)}
                    style={styles.category}
                  />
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

                {data.location ? (
                  <>
                    <GroupHeader title={t("location")} />
                    <View style={styles.map} pointerEvents="none">
                      <MapView
                        style={StyleSheet.absoluteFill}
                        {...basemapProps(scheme)}
                        initialRegion={regionAt(
                          [data.location.lng, data.location.lat],
                          15.5,
                          Math.min(
                            metrics.readable,
                            width -
                              insets.left -
                              insets.right -
                              space.gutter * 2,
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
                  </>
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
                    icon="penLine"
                    kind="tonal"
                    label={isStaff ? tg("replyTitle") : tm("replyTitle")}
                    onPress={reply}
                    testID="consultation-reply"
                  />
                </View>
              </View>
            ) : null}
          </ScrollView>
          {ios ? (
            // The system's own edge effect is off on detail pages (it would
            // stack with the hero's), so the page draws the band itself.
            <ScrollEdge
              visible={edgeVisible}
              color={colors.page}
              style={{ top: headerHeight }}
            />
          ) : null}
        </Reveal>
      ) : detail.isPending ? (
        <View
          style={[styles.loading, horizontal, { paddingTop: top + space.sm }]}
        >
          <View style={[styles.column, styles.intro]}>
            <Skeleton width="85%" height={40} />
            <View style={styles.byline}>
              <Skeleton width={44} height={44} rounded={radius.pill} />
              <Skeleton width="44%" height={20} />
            </View>
            <Skeleton height={112} rounded={radius.card} />
          </View>
        </View>
      ) : (
        <View style={[styles.center, { paddingTop: top }]}>
          {missing ? (
            <StateView
              icon="messageText"
              title={t("missing")}
              action={{
                label: t("seeAll"),
                icon: "messages",
                onPress: () => router.replace("/consultations"),
              }}
            />
          ) : (
            <ErrorStateView
              error={detail.error}
              onRetry={() => void detail.refetch()}
            />
          )}
        </View>
      )}
      {photos.viewer}
      {published && data ? (
        <ActionBar>
          <View style={styles.support}>
            <Figure
              value={data.supportCount}
              unit={t("supportUnit", { count: data.supportCount })}
              id={data.slug}
              size="figureSm"
              accessibilityLabel={t("supports", { count: data.supportCount })}
            />
            <View style={styles.supportAction}>
              <PillButton
                icon="heart"
                label={data.supported ? t("supported") : t("support")}
                kind={data.supported ? "tonal" : "ink"}
                selected={data.supported}
                accessibilityHint={t("supportHint")}
                onPress={() => toggle(data)}
                testID="post-support"
              />
            </View>
          </View>
        </ActionBar>
      ) : null}
    </View>
  );
}

/**
 * Where the case stands, as four steps on a line: Recibida, En revisión,
 * Respondida and Resuelta (or No procede). Steps behind it are ticked on the
 * soft pine, the current one is filled pine, the ones ahead (and a reply that
 * never came) stay grey, and the line is pine as far as the case has come.
 */
function StatusTimeline({
  status,
  answered,
}: {
  status: ConsultationStatus;
  answered: boolean;
}) {
  const t = useTranslations("consultations");
  const { colors } = useTheme();
  const steps: ConsultationStatus[] = [
    "open",
    "in_review",
    "answered",
    status === "rejected" ? "rejected" : "resolved",
  ];
  const current = steps.indexOf(status);
  /** The line runs pine up to the current step. */
  const reached = (index: number) => index <= current;

  return (
    <Card style={styles.timeline}>
      {steps.map((step, index) => {
        // A case can close without a reply: then Respondida stays grey.
        const done = index < current && (step !== "answered" || answered);
        const active = index === current;
        const label = t(`statusLabel.${step}`);
        const line = (on: boolean) => ({
          backgroundColor: on ? colors.accentInk : colors.paper3,
        });
        return (
          <View
            key={step}
            style={styles.step}
            accessible
            accessibilityLabel={
              active ? t("currentStatus", { status: label }) : label
            }
          >
            <View style={styles.track}>
              <View
                style={[
                  styles.segment,
                  index === 0 ? styles.hidden : line(reached(index)),
                ]}
              />
              <View
                style={[
                  styles.disc,
                  {
                    backgroundColor: active
                      ? colors.accent
                      : done
                        ? colors.brandSoft
                        : colors.paper3,
                  },
                ]}
              >
                <Icon
                  name={done ? "check" : STATUS_STYLE[step].icon}
                  size={16}
                  color={
                    active ? "onAccent" : done ? "accentInk" : "textTertiary"
                  }
                  weight="semibold"
                />
              </View>
              <View
                style={[
                  styles.segment,
                  index === steps.length - 1
                    ? styles.hidden
                    : line(reached(index + 1)),
                ]}
              />
            </View>
            <Text
              variant="callout"
              weight={active ? "700" : "500"}
              tone={active ? "primary" : "secondary"}
              align="center"
              numberOfLines={2}
            >
              {label}
            </Text>
          </View>
        );
      })}
    </Card>
  );
}

const DISC = 32;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, justifyContent: "center" },
  nav: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingBottom: space.sm,
  },
  spacer: { flex: 1 },
  content: { gap: space.lg, paddingTop: space.sm },
  column: { width: "100%", maxWidth: metrics.readable, alignSelf: "center" },
  intro: { gap: space.md },
  byline: { flexDirection: "row", alignItems: "center", gap: 12 },
  bylineText: { flex: 1, gap: 2 },
  category: { alignSelf: "center", maxWidth: "45%" },
  loading: { flex: 1 },
  timeline: {
    flexDirection: "row",
    paddingHorizontal: space.xs,
    paddingVertical: space.md,
  },
  step: { flex: 1, alignItems: "center", gap: space.sm },
  track: { flexDirection: "row", alignItems: "center", alignSelf: "stretch" },
  segment: { flex: 1, height: 2 },
  hidden: { opacity: 0 },
  disc: {
    width: DISC,
    height: DISC,
    borderRadius: DISC / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  map: {
    height: MAP_HEIGHT,
    borderRadius: radius.card,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  notice: { marginTop: space.md },
  discussion: { gap: space.md },
  support: { flexDirection: "row", alignItems: "center", gap: space.md },
  supportAction: { flex: 1 },
});

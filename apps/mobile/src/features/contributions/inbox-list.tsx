import { parseAppTarget } from "@ruta/shared/app-target";
import { renderNotification } from "@ruta/shared/open-keys";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import Animated, {
  FadeOut,
  LinearTransition,
  useReducedMotion,
} from "react-native-reanimated";
import { useTranslations } from "use-intl";
import { useAgo } from "@/i18n/ago";
import { API_ORIGIN } from "@/lib/config";
import { openTarget } from "@/lib/targets";
import { CategoryBadge, GlyphDisc } from "@/ui/category-badge";
import { CoverPhoto, PhotoFallback } from "@/ui/cover-photo";
import { categoryIcon } from "@/ui/icon";
import { ActivityRow, GroupHeader } from "@/ui/list";
import { PersonAvatar } from "@/ui/people";
import {
  ErrorStateView,
  Reveal,
  Skeleton,
  SkeletonLine,
  StateView,
} from "@/ui/states";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { curve, radius, space, timing, useTheme, withAlpha } from "@/ui/theme";
import { useMarkRead, useNotices } from "./notices";
import { KIND_TONE, noticeKind } from "./status";

const LEAD = 48;
const PREVIEW = 48;
const ANSWERED = "notifications.consultationAnswered";

/** A notice moving from "Nuevos" to "Anteriores" slides; a group that empties fades. */
const MOVE = LinearTransition.duration(timing.base);
const LEAVE = FadeOut.duration(timing.fast);

type Notice = NonNullable<
  ReturnType<typeof useNotices>["data"]
>["items"][number];

/**
 * The inbox: who wrote, what it is about and when. An unread notice is bolder
 * and sits on a soft fill, and says so with a word and an envelope, never by
 * colour alone. Read, its fill fades out over 220 ms as it moves down to
 * "Anteriores". At most 50 notices, so it is a plain scroll view and rows
 * can animate.
 */
export function InboxList() {
  const t = useTranslations("contributions");
  const tn = useTranslations("notifications");
  const root = useTranslations();
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const ago = useAgo();
  const list = useNotices();
  const markRead = useMarkRead();

  const open = (item: Notice) => {
    if (!item.readAt) markRead.mutate({ id: item.id });
    const target = item.href ? parseAppTarget(item.href) : null;
    if (target?.kind === "consultation" && item.messageKey === ANSWERED) {
      router.push({
        pathname: "/consultation/[slug]",
        params: { slug: target.ref, official: "1" },
      });
      return;
    }
    openTarget(item.href);
  };

  const row = (item: Notice) => {
    const unread = !item.readAt;
    const title =
      typeof item.params.title === "string" ? item.params.title : null;
    const reply = item.messageKey === ANSWERED && title;
    const heading = reply
      ? item.actorName
        ? tn("namedReply", { name: item.actorName })
        : tn("replyHeading")
      : renderNotification(root, item.messageKey, item.params);
    const preview = item.previewImage
      ? new URL(item.previewImage, `${API_ORIGIN}/`).href
      : null;
    const kind = noticeKind(item.messageKey);
    return (
      <Animated.View
        style={[
          styles.tint,
          {
            backgroundColor: unread
              ? colors.brandSoft
              : withAlpha(colors.brandSoft, 0),
            transitionProperty: "backgroundColor",
            transitionDuration: reduced ? timing.fast : timing.base,
            transitionTimingFunction: curve.out,
          },
        ]}
      >
        <ActivityRow
          title={heading}
          meta={reply ? title : undefined}
          onPress={() => open(item)}
          accessibilityLabel={[
            unread ? tn("unread") : null,
            heading,
            reply ? title : null,
            ago(item.createdAt),
          ]
            .filter(Boolean)
            .join(". ")}
          leading={
            item.actorName ? (
              <PersonAvatar
                name={item.actorName}
                image={item.actorImage}
                size={LEAD}
              />
            ) : item.messageKey === ANSWERED ? (
              <GlyphDisc icon="landmark" size={LEAD} tint="brand" />
            ) : item.categoryIcon ? (
              <CategoryBadge
                icon={item.categoryIcon}
                color={item.categoryColor}
                size={LEAD}
              />
            ) : (
              <GlyphDisc
                icon="bell"
                size={LEAD}
                tone={kind ? KIND_TONE[kind] : null}
              />
            )
          }
          trailing={
            <>
              {preview ? (
                <CoverPhoto
                  source={preview}
                  style={styles.preview}
                  fallback={
                    <PhotoFallback
                      icon={
                        item.categoryIcon
                          ? categoryIcon(item.categoryIcon)
                          : "image"
                      }
                      color={item.categoryColor}
                      glyph={22}
                    />
                  }
                />
              ) : null}
              {unread ? (
                <StatusTag label={tn("unread")} tone="accent" icon="mail" />
              ) : null}
              <Text variant="callout" tone="tertiary">
                {ago(item.createdAt)}
              </Text>
            </>
          }
        />
      </Animated.View>
    );
  };

  let body: ReactNode;
  if (list.isPending) {
    body = [0, 1, 2, 3].map((index) => (
      <View key={index} style={styles.skeleton}>
        <Skeleton width={LEAD} height={LEAD} rounded={LEAD / 2} />
        <View style={styles.flex}>
          <SkeletonLine width="85%" />
          <SkeletonLine width="30%" lineHeight={20} />
        </View>
      </View>
    ));
  } else if (list.isError) {
    body = (
      <ErrorStateView error={list.error} onRetry={() => void list.refetch()} />
    );
  } else if (list.data.items.length === 0) {
    body = (
      <StateView
        icon="bell"
        title={t("inboxEmpty")}
        body={t("inboxEmptyBody")}
      />
    );
  } else {
    const items = list.data.items;
    const groups = [
      ["new", t("inboxNew"), items.filter((item) => !item.readAt)],
      ["earlier", t("inboxEarlier"), items.filter((item) => item.readAt)],
    ] as const;
    let first = true;
    const children: ReactNode[] = [];
    for (const [key, title, group] of groups) {
      if (group.length === 0) continue;
      children.push(
        <Animated.View key={`group-${key}`} layout={MOVE} exiting={LEAVE}>
          <GroupHeader title={title} first={first} />
        </Animated.View>,
      );
      first = false;
      // One parent for every row, so a notice keeps its key as it moves.
      for (const item of group) {
        children.push(
          <Animated.View key={item.id} layout={MOVE} exiting={LEAVE}>
            {row(item)}
          </Animated.View>,
        );
      }
    }
    body = <Reveal>{children}</Reveal>;
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.page }}
      contentContainerStyle={styles.list}
      refreshControl={
        <RefreshControl
          refreshing={list.isRefetching}
          onRefresh={() => void list.refetch()}
          tintColor={colors.accent}
        />
      }
    >
      {body}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: {
    flexGrow: 1,
    paddingHorizontal: space.gutter,
    paddingBottom: space.xxl + space.xl,
  },
  /** The unread fill reaches past the gutter, as `ActivityRow highlighted`. */
  tint: {
    marginHorizontal: -(space.sm + 4),
    paddingHorizontal: space.sm + 4,
    borderRadius: radius.card,
    borderCurve: "continuous",
  },
  skeleton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: space.md,
  },
  flex: { flex: 1, gap: 2 },
  preview: {
    width: PREVIEW,
    height: PREVIEW,
    borderRadius: 12,
    borderCurve: "continuous",
  },
});

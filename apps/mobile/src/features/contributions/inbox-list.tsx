import { parseAppTarget } from "@ruta/shared/app-target";
import { renderNotification } from "@ruta/shared/open-keys";
import { router } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { type ReactNode, useState } from "react";
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import Animated, { FadeOut, LinearTransition } from "react-native-reanimated";
import { useTranslations } from "use-intl";
import { useAgo } from "@/i18n/ago";
import { API_ORIGIN } from "@/lib/config";
import { openTarget } from "@/lib/targets";
import { CategoryBadge, GlyphDisc } from "@/ui/category-badge";
import { CoverPhoto, PhotoFallback } from "@/ui/cover-photo";
import { categoryIcon, Icon, type IconName } from "@/ui/icon";
import { GroupHeader } from "@/ui/list";
import { PersonAvatar } from "@/ui/people";
import {
  ErrorStateView,
  Reveal,
  Skeleton,
  SkeletonLine,
  StateView,
} from "@/ui/states";
import { Card } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { space, timing, useTheme } from "@/ui/theme";
import { useMarkRead, useNotices } from "./notices";
import {
  KIND_TONE,
  type NoticeOutcome,
  noticeKind,
  noticeOutcome,
} from "./status";

const LEAD = 44;
const PREVIEW = 44;
const BADGE = 20;
const ANSWERED = "notifications.consultationAnswered";
const MARK_READ = "markRead";

/** A group moving or emptying: the cards slide and fade as notices become read. */
const MOVE = LinearTransition.duration(timing.base);
const LEAVE = FadeOut.duration(timing.fast);

type Notice = NonNullable<
  ReturnType<typeof useNotices>["data"]
>["items"][number];

const OUTCOME: Record<
  NoticeOutcome,
  { icon: IconName; ink: "successInk" | "dangerInk" | "accentInk" }
> = {
  approved: { icon: "checkCircle", ink: "successInk" },
  rejected: { icon: "closeCircle", ink: "dangerInk" },
  answered: { icon: "landmark", ink: "accentInk" },
};

/**
 * The inbox: who wrote, what it is about and when, in one card per group.
 * What the notice is about leads (an avatar, a sign or a category) with how it
 * ended on its corner; an unread notice has a bolder title, and says so in its
 * accessibility label, never by colour alone. At most 50 notices, so it is a
 * plain scroll view and cards can animate.
 */
export function InboxList() {
  const t = useTranslations("contributions");
  const tn = useTranslations("notifications");
  const root = useTranslations();
  const { colors } = useTheme();
  const ago = useAgo();
  const list = useNotices();
  const markRead = useMarkRead();
  const headerHeight = useHeaderHeight();
  const [frame, setFrame] = useState(0);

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
    const outcome = noticeOutcome(item.messageKey);
    const when = ago(item.createdAt);
    return (
      <Pressable
        onPress={() => open(item)}
        accessible
        accessibilityRole="button"
        accessibilityLabel={[
          unread ? tn("unread") : null,
          heading,
          reply ? title : null,
          when,
        ]
          .filter(Boolean)
          .join(". ")}
        accessibilityActions={
          unread ? [{ name: MARK_READ, label: tn("markRead") }] : undefined
        }
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === MARK_READ) {
            markRead.mutate({ id: item.id });
          }
        }}
        style={({ pressed }) => [
          styles.row,
          pressed && { backgroundColor: colors.paper3 },
        ]}
      >
        <View style={styles.lead}>
          {item.actorName ? (
            <PersonAvatar
              name={item.actorName}
              image={item.actorImage}
              size={LEAD}
            />
          ) : item.categoryIcon ? (
            <CategoryBadge
              icon={item.categoryIcon}
              color={item.categoryColor}
              size={LEAD}
            />
          ) : (
            <GlyphDisc
              icon={item.messageKey === ANSWERED ? "chat" : "bell"}
              size={LEAD}
              tint={item.messageKey === ANSWERED ? "brand" : "neutral"}
              tone={kind ? KIND_TONE[kind] : null}
            />
          )}
          {outcome ? (
            <View
              style={[styles.badge, { backgroundColor: colors.card }]}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <Icon
                name={OUTCOME[outcome].icon}
                size={BADGE}
                color={OUTCOME[outcome].ink}
                weight="semibold"
              />
            </View>
          ) : null}
        </View>
        <View style={styles.text}>
          <Text
            weight={unread ? "600" : "400"}
            tone={unread ? "primary" : "secondary"}
            numberOfLines={3}
          >
            {heading}
          </Text>
          {reply ? (
            <Text variant="callout" tone="secondary" numberOfLines={2}>
              {title}
            </Text>
          ) : null}
          <Text variant="callout" tone="tertiary">
            {when}
          </Text>
        </View>
        {preview ? (
          <CoverPhoto
            source={preview}
            style={styles.preview}
            fallback={
              <PhotoFallback
                icon={
                  item.categoryIcon ? categoryIcon(item.categoryIcon) : "image"
                }
                color={item.categoryColor}
                glyph={22}
              />
            }
          />
        ) : null}
      </Pressable>
    );
  };

  const empty = list.isSuccess && list.data.items.length === 0;
  let body: ReactNode;
  if (list.isPending) {
    body = (
      <Card padded={false}>
        {[0, 1, 2, 3].map((index) => (
          <View key={index} style={styles.row}>
            <Skeleton width={LEAD} height={LEAD} rounded={LEAD / 2} />
            <View style={styles.text}>
              <SkeletonLine width="85%" />
              <SkeletonLine width="30%" lineHeight={20} />
            </View>
          </View>
        ))}
      </Card>
    );
  } else if (list.isError) {
    body = (
      <ErrorStateView
        layout="inline"
        error={list.error}
        onRetry={() => void list.refetch()}
      />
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
        <Animated.View key={key} layout={MOVE} exiting={LEAVE}>
          <GroupHeader title={title} first={first} />
          <Card padded={false} style={styles.group}>
            {group.map((item) => (
              <View key={item.id}>{row(item)}</View>
            ))}
          </Card>
        </Animated.View>,
      );
      first = false;
    }
    body = <Reveal>{children}</Reveal>;
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.page }}
      onLayout={(event) => setFrame(event.nativeEvent.layout.height)}
      contentContainerStyle={[
        styles.list,
        // The automatic inset hides the top of the content under the large
        // title, so the empty state centres in what is left below it.
        empty && Platform.OS === "ios" && frame > 0
          ? { minHeight: frame - headerHeight }
          : null,
      ]}
      refreshControl={
        <RefreshControl
          refreshing={list.isRefetching}
          onRefresh={() => void list.refetch()}
          tintColor={colors.accentInk}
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
  group: { overflow: "hidden" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
  },
  lead: { width: LEAD, height: LEAD },
  /** On the subject's corner, ringed in the card's colour. */
  badge: {
    position: "absolute",
    right: -6,
    bottom: -6,
    width: BADGE + 4,
    height: BADGE + 4,
    borderRadius: (BADGE + 4) / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flex: 1, gap: space.xxs },
  preview: {
    width: PREVIEW,
    height: PREVIEW,
    borderRadius: 10,
    borderCurve: "continuous",
  },
});

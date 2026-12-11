import { parseAppTarget } from "@ruta/shared/app-target";
import { renderNotification } from "@ruta/shared/open-keys";
import { FlashList } from "@shopify/flash-list";
import { Image } from "expo-image";
import { router } from "expo-router";
import { Bell, Landmark, Mail, WifiOff } from "lucide-react-native";
import { type ReactElement, useMemo } from "react";
import { RefreshControl, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { isNetworkError } from "@/features/offline/fallback";
import { useAgo } from "@/i18n/ago";
import { API_ORIGIN } from "@/lib/config";
import { openTarget } from "@/lib/targets";
import { CategoryBadge, GlyphDisc } from "@/ui/category-badge";
import { ActivityRow, GroupHeader } from "@/ui/list";
import { PersonAvatar } from "@/ui/people";
import { Skeleton, SkeletonLine, StateView } from "@/ui/states";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";
import { useMarkRead, useNotices } from "./notices";

const LEAD = 48;
const PREVIEW = 48;
const ANSWERED = "notifications.consultationAnswered";

type Notice = NonNullable<
  ReturnType<typeof useNotices>["data"]
>["items"][number];
type Entry =
  | { type: "header"; key: string; title: string; first: boolean }
  | { type: "item"; key: string; item: Notice };

/**
 * The inbox: who wrote, what it is about and when. An unread notice is bolder
 * and sits on a soft fill, and says so with a word and an envelope, never by
 * colour alone.
 */
export function InboxList({ header }: { header: ReactElement }) {
  const t = useTranslations("contributions");
  const tc = useTranslations("common");
  const tn = useTranslations("notifications");
  const root = useTranslations();
  const { colors } = useTheme();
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

  const entries = useMemo(() => {
    const items = list.data?.items ?? [];
    const out: Entry[] = [];
    for (const [key, title, group] of [
      ["new", t("inboxNew"), items.filter((item) => !item.readAt)],
      ["earlier", t("inboxEarlier"), items.filter((item) => item.readAt)],
    ] as const) {
      if (group.length === 0) continue;
      out.push({ type: "header", key, title, first: out.length === 0 });
      for (const item of group) out.push({ type: "item", key: item.id, item });
    }
    return out;
  }, [list.data, t]);

  return (
    <FlashList
      data={entries}
      keyExtractor={(entry) => entry.key}
      getItemType={(entry) => entry.type}
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.page }}
      contentContainerStyle={styles.list}
      ListHeaderComponent={header}
      refreshControl={
        <RefreshControl
          refreshing={list.isRefetching}
          onRefresh={() => void list.refetch()}
          tintColor={colors.accent}
        />
      }
      ListEmptyComponent={
        list.isPending ? (
          <View>
            {[0, 1, 2, 3].map((index) => (
              <View key={index} style={styles.row}>
                <Skeleton width={LEAD} height={LEAD} rounded={LEAD / 2} />
                <View style={styles.flex}>
                  <SkeletonLine width="85%" />
                  <SkeletonLine width="30%" lineHeight={20} />
                </View>
              </View>
            ))}
          </View>
        ) : list.isError ? (
          <StateView
            icon={isNetworkError(list.error) ? WifiOff : Bell}
            tone={isNetworkError(list.error) ? "neutral" : "danger"}
            title={
              isNetworkError(list.error) ? tc("offline") : tc("errorTitle")
            }
            body={
              isNetworkError(list.error) ? tc("offlineBody") : tc("errorBody")
            }
            action={{ label: tc("retry"), onPress: () => void list.refetch() }}
          />
        ) : (
          <StateView
            icon={Bell}
            title={t("inboxEmpty")}
            body={t("inboxEmptyBody")}
          />
        )
      }
      renderItem={({ item: entry }) => {
        if (entry.type === "header") {
          return <GroupHeader title={entry.title} first={entry.first} />;
        }
        const { item } = entry;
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
        return (
          <View
            style={
              unread
                ? [styles.unread, { backgroundColor: colors.brandSoft }]
                : null
            }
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
                  <GlyphDisc icon={Landmark} size={LEAD} tint="brand" />
                ) : item.categoryIcon ? (
                  <CategoryBadge
                    icon={item.categoryIcon}
                    color={item.categoryColor}
                    size={LEAD}
                  />
                ) : (
                  <GlyphDisc icon={Bell} size={LEAD} />
                )
              }
              trailing={
                <>
                  {preview ? (
                    <Image
                      source={preview}
                      style={[styles.preview, { backgroundColor: colors.fill }]}
                      contentFit="cover"
                      accessible={false}
                    />
                  ) : null}
                  {unread ? (
                    <StatusTag label={tn("unread")} tone="accent" icon={Mail} />
                  ) : null}
                  <Text variant="callout" tone="tertiary">
                    {ago(item.createdAt)}
                  </Text>
                </>
              }
            />
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  list: {
    paddingHorizontal: space.gutter,
    paddingBottom: space.xxl + space.xl,
  },
  /** An unread notice rests on a soft fill that reaches past the gutter's text edge. */
  unread: {
    marginHorizontal: -space.sm - 4,
    paddingHorizontal: space.sm + 4,
    borderRadius: radius.card,
    borderCurve: "continuous",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: space.md,
  },
  flex: { flex: 1, gap: 2 },
  preview: { width: PREVIEW, height: PREVIEW, borderRadius: 12 },
});

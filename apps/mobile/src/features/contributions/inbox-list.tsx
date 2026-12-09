import { parseAppTarget } from "@ruta/shared/app-target";
import { renderNotification } from "@ruta/shared/open-keys";
import { FlashList } from "@shopify/flash-list";
import { Image } from "expo-image";
import { router } from "expo-router";
import { Bell, Landmark, Mail, WifiOff } from "lucide-react-native";
import type { ReactElement } from "react";
import { RefreshControl, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { isNetworkError } from "@/features/offline/fallback";
import { useAgo } from "@/i18n/ago";
import { API_ORIGIN } from "@/lib/config";
import { openTarget } from "@/lib/targets";
import { CategoryBadge, GlyphDisc } from "@/ui/category-badge";
import { Facts, timeFact } from "@/ui/facts";
import { PersonAvatar } from "@/ui/people";
import { PressableScale } from "@/ui/pressable";
import { Skeleton, SkeletonLine, StateView } from "@/ui/states";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";
import { useMarkRead, useNotices } from "./notices";

const LEAD = 44;
const PREVIEW = 52;
const ANSWERED = "notifications.consultationAnswered";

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

  const open = (item: NonNullable<typeof list.data>["items"][number]) => {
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

  return (
    <FlashList
      data={list.data?.items ?? []}
      keyExtractor={(item) => item.id}
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.background }}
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
          <View style={styles.skeletons}>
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
      renderItem={({ item }) => {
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
          <PressableScale
            onPress={() => open(item)}
            scaleTo={0.985}
            accessibilityRole="button"
            accessibilityLabel={[
              unread ? tn("unread") : null,
              heading,
              reply ? title : null,
              ago(item.createdAt),
            ]
              .filter(Boolean)
              .join(". ")}
            style={[
              styles.row,
              unread && { backgroundColor: colors.brandSoft },
            ]}
          >
            {item.actorName ? (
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
            )}
            <View style={styles.flex}>
              <Text weight={unread ? "700" : "400"} numberOfLines={3}>
                {heading}
              </Text>
              {reply ? (
                <Text
                  tone="secondary"
                  weight={unread ? "600" : "400"}
                  numberOfLines={2}
                >
                  {title}
                </Text>
              ) : null}
              <Facts
                facts={[
                  timeFact(ago(item.createdAt)),
                  unread ? { text: tn("unread"), icon: Mail } : null,
                ]}
              />
            </View>
            {preview ? (
              <Image
                source={preview}
                style={[styles.preview, { backgroundColor: colors.fill }]}
                contentFit="cover"
                accessible={false}
              />
            ) : null}
          </PressableScale>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: space.sm, paddingBottom: space.xxl + space.xl },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md - 4,
    paddingVertical: space.md - 4,
    paddingHorizontal: space.sm + 4,
    borderRadius: radius.card,
    borderCurve: "continuous",
  },
  flex: { flex: 1, gap: 2 },
  preview: { width: PREVIEW, height: PREVIEW, borderRadius: 12 },
  skeletons: { gap: space.sm, paddingHorizontal: space.sm + 4 },
});

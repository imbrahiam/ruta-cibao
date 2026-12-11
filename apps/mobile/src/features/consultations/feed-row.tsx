import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { useAgo } from "@/i18n/ago";
import { CategoryBadge } from "@/ui/category-badge";
import { ActivityRow } from "@/ui/list";
import { PersonAvatar } from "@/ui/people";
import { space, useTheme } from "@/ui/theme";
import type { FeedItem } from "./feed";
import { PostActions } from "./post-actions";

const AVATAR = 44;
const BADGE = 20;

/**
 * One case in the feed, in two rows: who opened it (their face, the case's
 * category on its corner), the title, the author, and the town with how long
 * ago; then the support pill, the ayuntamiento's replies and the menu. The
 * group it sits in says its status.
 */
export function FeedRow({
  item,
  onSupport,
}: {
  item: FeedItem;
  onSupport: () => void;
}) {
  const t = useTranslations("consultations");
  const tt = useTranslations("traffic");
  const ago = useAgo();
  const { colors } = useTheme();
  const author = item.openedBy ?? tt("resident");
  const where = `${item.municipalityName}, ${ago(item.createdAt)}`;
  return (
    <View style={styles.row}>
      <View style={styles.activity}>
        <ActivityRow
          title={item.title}
          meta={`${author}\n${where}`}
          leading={
            <View style={styles.face}>
              <PersonAvatar
                name={item.openedBy}
                image={item.openedByImage}
                size={AVATAR}
              />
              <View style={[styles.badge, { borderColor: colors.card }]}>
                <CategoryBadge
                  icon={item.categoryIcon}
                  color={item.categoryColor}
                  size={BADGE}
                  inverse
                />
              </View>
            </View>
          }
          accessibilityLabel={`${item.title}. ${item.categoryName}. ${author}. ${where}. ${t(`statusLabel.${item.status}`)}. ${t("supports", { count: item.supportCount })}`}
          onPress={() => router.push(`/consultation/${item.slug}`)}
          testID={`consultation-${item.slug}`}
        />
      </View>
      <PostActions
        slug={item.slug}
        supported={item.supported}
        supportCount={item.supportCount}
        replies={item.responseCount}
        onSupport={onSupport}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingBottom: space.sm + 4 },
  /** The row's own bottom padding is the gap to the actions; half of it is enough. */
  activity: { paddingHorizontal: space.md, marginBottom: -space.sm },
  face: { width: AVATAR, height: AVATAR },
  badge: {
    position: "absolute",
    right: -4,
    bottom: -4,
    borderWidth: 2,
    borderRadius: 8,
    borderCurve: "continuous",
  },
});

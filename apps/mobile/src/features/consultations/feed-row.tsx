import { router } from "expo-router";
import type { AccessibilityActionEvent } from "react-native";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { useMemberAction } from "@/features/auth/session";
import { useAgo } from "@/i18n/ago";
import { CategoryBadge } from "@/ui/category-badge";
import { ActivityRow } from "@/ui/list";
import { PersonAvatar } from "@/ui/people";
import { radius, space, useTheme } from "@/ui/theme";
import type { FeedItem } from "./feed";
import { PostActions } from "./post-actions";
import { shareConsultation } from "./share";

const AVATAR = 44;
const BADGE = 20;

/**
 * One case in the feed, in two rows: who opened it (their face, the case's
 * category on its corner), the title, the author, and the town with how long
 * ago; then the support pill, share and the menu. The group it sits in says
 * its status. For a screen reader the whole card is one stop that reads the
 * case and offers support, share and report as actions.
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
  const tc = useTranslations("common");
  const ts = useTranslations("safety");
  const ago = useAgo();
  const { colors } = useTheme();
  const asMember = useMemberAction();
  const author = item.openedBy ?? tt("resident");
  const where = `${item.municipalityName}, ${ago(item.createdAt)}`;
  const open = () => router.push(`/consultation/${item.slug}`);
  const onAction = ({ nativeEvent }: AccessibilityActionEvent) => {
    switch (nativeEvent.actionName) {
      case "activate":
        open();
        break;
      case "support":
        onSupport();
        break;
      case "share":
        void shareConsultation(item.slug);
        break;
      case "report":
        asMember(() =>
          router.push({
            pathname: "/safety/report",
            params: { kind: "consultation", ref: item.slug },
          }),
        );
        break;
    }
  };
  return (
    <View
      style={styles.row}
      testID={`consultation-${item.slug}`}
      accessible
      accessibilityRole="button"
      accessibilityLabel={[
        item.title,
        author,
        item.municipalityName,
        t(`statusLabel.${item.status}`),
        t("supports", { count: item.supportCount }),
      ].join(", ")}
      accessibilityActions={[
        { name: "activate" },
        {
          name: "support",
          label: item.supported ? t("unsupport") : t("support"),
        },
        { name: "share", label: tc("share") },
        { name: "report", label: ts("report.action") },
      ]}
      onAccessibilityAction={onAction}
    >
      <View
        style={styles.activity}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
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
          onPress={open}
        />
      </View>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <PostActions
          slug={item.slug}
          supported={item.supported}
          supportCount={item.supportCount}
          onSupport={onSupport}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingBottom: space.sm + 4 },
  /** The row's own bottom padding is the gap to the actions; half of it is enough. */
  activity: { paddingHorizontal: space.md, marginBottom: -space.sm },
  face: {
    width: AVATAR,
    height: AVATAR,
    alignSelf: "flex-start",
    marginTop: 2,
  },
  badge: {
    position: "absolute",
    right: -4,
    bottom: -4,
    borderWidth: 2,
    borderRadius: radius.sm,
    borderCurve: "continuous",
  },
});

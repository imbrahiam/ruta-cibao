import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import Animated, {
  FadeInDown,
  LayoutAnimationConfig,
  ReduceMotion,
} from "react-native-reanimated";
import { useFormatter, useTranslations } from "use-intl";
import { useAgo } from "@/i18n/ago";
import { categoryIcon, Icon } from "@/ui/icon";
import { ActivityRow } from "@/ui/list";
import { PersonAvatar } from "@/ui/people";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { motion, space } from "@/ui/theme";
import type { FeedItem } from "./feed";
import { PostActions } from "./post-actions";
import { STATUS_STYLE } from "./status";

export function FeedRow({
  item,
  onSupport,
}: {
  item: FeedItem;
  onSupport: () => void;
}) {
  const t = useTranslations("consultations");
  const tt = useTranslations("traffic");
  const format = useFormatter();
  const ago = useAgo();
  const author = item.openedBy ?? tt("resident");
  const date = ago(item.createdAt);
  const status = STATUS_STYLE[item.status];
  const open = () => router.push(`/consultation/${item.slug}`);
  return (
    <View style={styles.row}>
      <View style={styles.activity}>
        <ActivityRow
          title={item.title}
          meta={`${author}\n${item.municipalityName}`}
          leading={
            <PersonAvatar
              name={item.openedBy}
              image={item.openedByImage}
              size={48}
            />
          }
          trailing={
            <View style={styles.count}>
              <Icon
                name="heart"
                size={16}
                color={item.supported ? "accentInk" : "textSecondary"}
                filled={item.supported}
              />
              <View style={styles.countValue}>
                <LayoutAnimationConfig skipEntering>
                  <Animated.View key={item.supportCount} entering={rollCount}>
                    <Text variant="bodyStrong" tabular numberOfLines={1}>
                      {format.number(item.supportCount)}
                    </Text>
                  </Animated.View>
                </LayoutAnimationConfig>
              </View>
            </View>
          }
          accessibilityLabel={`${item.title}. ${author}. ${item.municipalityName}. ${date}. ${t(`statusLabel.${item.status}`)}. ${t("supports", { count: item.supportCount })}`}
          onPress={open}
          testID={`consultation-${item.slug}`}
        />
      </View>
      <View style={styles.metadata}>
        <StatusTag
          label={item.categoryName}
          tone="neutral"
          icon={categoryIcon(item.categoryIcon)}
        />
        <StatusTag
          label={t(`statusLabel.${item.status}`)}
          tone={status.tone}
          icon={status.icon}
        />
        <Text variant="callout" tone="secondary" tabular style={styles.date}>
          {date}
        </Text>
      </View>
      <PostActions
        slug={item.slug}
        supported={item.supported}
        supportCount={item.supportCount}
        replies={item.responseCount}
        onSupport={onSupport}
        onReply={open}
      />
    </View>
  );
}

const rollCount = FadeInDown.duration(motion.quick.duration)
  .withInitialValues({ opacity: 0, transform: [{ translateY: 8 }] })
  .reduceMotion(ReduceMotion.System);

const styles = StyleSheet.create({
  activity: { paddingHorizontal: space.md },
  row: { gap: space.xs, paddingBottom: space.md },
  metadata: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
  },
  date: { marginStart: "auto" },
  countValue: { overflow: "hidden" },
  count: { flexDirection: "row", alignItems: "center", gap: space.xs },
});

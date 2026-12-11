import { Heart, MessageCircle, Share2 } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { ContentMenu } from "@/features/safety/content-menu";
import { Icon } from "@/ui/icon";
import { PressableScale } from "@/ui/pressable";
import { IconButton } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { radius, space, TOUCH, useTheme } from "@/ui/theme";
import { shareConsultation } from "./share";

type PostActionsProps = {
  slug: string;
  supported: boolean;
  supportCount: number;
  replies: number;
  onSupport: () => void;
  onReply: () => void;
};

export function PostActions({
  slug,
  supported,
  supportCount,
  replies,
  onSupport,
  onReply,
}: PostActionsProps) {
  const t = useTranslations("consultations");
  const tc = useTranslations("common");
  const format = useFormatter();
  const { colors } = useTheme();
  const share = () => void shareConsultation(slug);
  return (
    <View style={styles.row}>
      <PressableScale
        onPress={onSupport}
        accessibilityRole="button"
        accessibilityState={{ selected: supported }}
        accessibilityLabel={`${supported ? t("supported") : t("support")}, ${t("supports", { count: supportCount })}`}
        style={[
          styles.action,
          {
            backgroundColor: supported ? colors.brandSoft : colors.paper3,
            borderColor: supported ? colors.accentInk : "transparent",
          },
        ]}
        testID="post-support"
      >
        <Icon
          as={Heart}
          size={18}
          color={supported ? "accentInk" : "textSecondary"}
          fill={supported ? colors.accentInk : undefined}
        />
        <Text variant="label" tabular numberOfLines={1}>
          {format.number(supportCount)}
        </Text>
      </PressableScale>
      <PressableScale
        onPress={onReply}
        accessibilityRole="button"
        accessibilityLabel={t("responses", { count: replies })}
        style={[styles.action, { backgroundColor: colors.paper3 }]}
        testID="post-reply"
      >
        <Icon as={MessageCircle} size={18} color="textSecondary" />
        <Text variant="label" tabular numberOfLines={1}>
          {format.number(replies)}
        </Text>
      </PressableScale>
      <IconButton icon={Share2} label={tc("share")} onPress={share} />
      <View style={styles.spacer} />
      <ContentMenu
        target={{ kind: "consultation", ref: slug }}
        onShare={share}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: space.xs,
    paddingHorizontal: space.md,
  },
  action: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    minHeight: TOUCH,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: "transparent",
  },
  spacer: { flex: 1 },
});

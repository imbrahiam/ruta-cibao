import { Heart, MessageCircle, Share2 } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { ContentMenu } from "@/features/safety/content-menu";
import { Icon } from "@/ui/icon";
import { PressableScale } from "@/ui/pressable";
import { Text } from "@/ui/text";
import { useTheme } from "@/ui/theme";
import { shareConsultation } from "./share";

type PostActionsProps = {
  id: string;
  slug: string;
  supported: boolean;
  supportCount: number;
  replies: number;
  onSupport: () => void;
  onReply: () => void;
  /** After the author is hidden from the menu. */
  onHidden?: () => void;
  /** The case is the viewer's own: no hide or report in the menu. */
  isMine?: boolean;
};

/**
 * Support, replies, share and the safety menu, in one row under a case. The
 * count beside each glyph is display-sized and never the only sign of state:
 * the heart fills and its label says whether you support.
 */
export function PostActions({
  slug,
  supported,
  supportCount,
  replies,
  onSupport,
  onReply,
  onHidden,
  isMine = false,
}: PostActionsProps) {
  const t = useTranslations("consultations");
  const tc = useTranslations("common");
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <PressableScale
        onPress={onSupport}
        accessibilityRole="button"
        accessibilityState={{ selected: supported }}
        accessibilityLabel={`${supported ? t("supported") : t("support")}, ${t("supports", { count: supportCount })}`}
        style={styles.action}
        testID="post-support"
      >
        <Icon
          as={Heart}
          size={22}
          color={supported ? colors.heart : "textSecondary"}
          fill={supported ? colors.heart : undefined}
        />
        <Text
          variant="bodyStrong"
          tone={supported ? "primary" : "secondary"}
          tabular
        >
          {supportCount}
        </Text>
      </PressableScale>
      <PressableScale
        onPress={onReply}
        accessibilityRole="button"
        accessibilityLabel={`${t("responses", { count: replies })}`}
        style={styles.action}
        testID="post-reply"
      >
        <Icon as={MessageCircle} size={22} color="textSecondary" />
        <Text variant="bodyStrong" tone="secondary" tabular>
          {replies}
        </Text>
      </PressableScale>
      <PressableScale
        onPress={() => void shareConsultation(slug)}
        accessibilityRole="button"
        accessibilityLabel={tc("share")}
        style={styles.action}
      >
        <Icon as={Share2} size={22} color="textSecondary" />
      </PressableScale>
      <View style={styles.spacer} />
      {isMine ? null : (
        <ContentMenu
          target={{ kind: "consultation", ref: slug }}
          onShare={() => void shareConsultation(slug)}
          onHidden={onHidden}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  action: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    minHeight: 44,
    minWidth: 44,
    paddingRight: 10,
  },
  spacer: { flex: 1 },
});

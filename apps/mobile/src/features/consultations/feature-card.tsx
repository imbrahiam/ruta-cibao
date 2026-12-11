import { Image } from "expo-image";
import { router } from "expo-router";
import { Heart, MessageCircle } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useFormatter, useTranslations } from "use-intl";
import { useAgo } from "@/i18n/ago";
import { API_ORIGIN } from "@/lib/config";
import { categoryIcon, Icon } from "@/ui/icon";
import { PressableScale } from "@/ui/pressable";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { palettes, radius, space, useTheme } from "@/ui/theme";
import type { FeedItem } from "./feed";
import { STATUS_STYLE } from "./status";

export const FEATURE_WIDTH = 276;
export const FEATURE_HEIGHT = 260;

/** A case with photos, large: the first photo, a scrim, the title and the numbers. */
export function FeatureCard({
  item,
  width,
}: {
  item: FeedItem;
  width: number;
}) {
  const t = useTranslations("consultations");
  const ago = useAgo();
  const format = useFormatter();
  const reduced = useReducedMotion();
  const { colors } = useTheme();
  const photo = item.photos?.[0];
  const status = STATUS_STYLE[item.status];
  return (
    <PressableScale
      onPress={() => router.push(`/consultation/${item.slug}`)}
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}. ${item.categoryName}, ${item.municipalityName}. ${t(`statusLabel.${item.status}`)}. ${t("supports", { count: item.supportCount })}`}
      style={[styles.card, { width, backgroundColor: palettes.dark.page }]}
      testID={`consultation-feature-${item.slug}`}
    >
      {photo ? (
        <Image
          source={new URL(photo.url, `${API_ORIGIN}/`).href}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          recyclingKey={photo.url}
          transition={reduced ? 0 : 150}
          accessible={false}
        />
      ) : null}
      <View
        pointerEvents="none"
        style={[
          styles.scrim,
          {
            experimental_backgroundImage:
              "linear-gradient(180deg, rgba(0, 0, 0, 0), rgba(0, 0, 0, 0.84))",
          },
        ]}
      />
      <View style={styles.status}>
        <StatusTag
          label={t(`statusLabel.${item.status}`)}
          tone={status.tone}
          icon={status.icon}
          solid
        />
      </View>
      <View style={styles.caption}>
        <Text variant="title3" weight="700" tone="onInk" numberOfLines={3}>
          {item.title}
        </Text>
        <View style={styles.line}>
          <Icon
            as={categoryIcon(item.categoryIcon)}
            size={14}
            color="onAccent"
          />
          <Text
            variant="callout"
            tone="onInk"
            numberOfLines={1}
            style={styles.flex}
          >
            {item.categoryName}, {item.municipalityName}
          </Text>
        </View>
        <View style={styles.line}>
          <Text variant="callout" tone="onInk" style={styles.flex}>
            {ago(item.createdAt)}
          </Text>
          <View style={styles.count}>
            <Icon
              as={Heart}
              size={14}
              color="onAccent"
              fill={item.supported ? colors.onAccent : undefined}
            />
            <Text variant="callout" tone="onInk" tabular numberOfLines={1}>
              {format.number(item.supportCount)}
            </Text>
          </View>
          {item.responseCount > 0 ? (
            <View style={styles.count}>
              <Icon as={MessageCircle} size={14} color="onAccent" />
              <Text variant="callout" tone="onInk" tabular numberOfLines={1}>
                {format.number(item.responseCount)}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: FEATURE_HEIGHT,
    borderRadius: radius.hero,
    borderCurve: "continuous",
    overflow: "hidden",
    justifyContent: "flex-end",
  },
  scrim: { position: "absolute", left: 0, right: 0, bottom: 0, height: "75%" },
  status: { alignSelf: "flex-start", margin: space.md, marginBottom: "auto" },
  caption: { padding: space.md, gap: space.xs },
  line: { flexDirection: "row", alignItems: "center", gap: 6 },
  flex: { flex: 1 },
  count: { flexDirection: "row", alignItems: "center", gap: 4 },
});

import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { useAgo } from "@/i18n/ago";
import { CoverPhoto } from "@/ui/cover-photo";
import { categoryIcon, Icon } from "@/ui/icon";
import { PressableScale } from "@/ui/pressable";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { pinTone, radius, space } from "@/ui/theme";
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
  const photo = item.photos?.[0];
  const status = STATUS_STYLE[item.status];
  return (
    <PressableScale
      onPress={() => router.push(`/consultation/${item.slug}`)}
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}. ${item.categoryName}, ${item.municipalityName}. ${t(`statusLabel.${item.status}`)}. ${t("supports", { count: item.supportCount })}`}
      style={[
        styles.card,
        { width, backgroundColor: pinTone(item.categoryColor) },
      ]}
      testID={`consultation-feature-${item.slug}`}
    >
      {/* Without its photo (or when it fails) the card keeps the category's
          own tone with its glyph, never a dark slab. */}
      <CoverPhoto
        source={photo?.url}
        style={[StyleSheet.absoluteFill, styles.transparent]}
        fallback={
          <View style={styles.glyph}>
            <Icon
              name={categoryIcon(item.categoryIcon)}
              size={56}
              color="rgba(255, 255, 255, 0.85)"
              weight="regular"
            />
          </View>
        }
      />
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
        {/* Two facts, each whole: they share a line or take one each. */}
        <View style={styles.facts}>
          <View style={styles.fact}>
            <Icon
              name={categoryIcon(item.categoryIcon)}
              size={14}
              color="onAccent"
            />
            <Text
              variant="callout"
              tone="onInk"
              numberOfLines={1}
              style={styles.shrink}
            >
              {item.categoryName}
            </Text>
          </View>
          <View style={styles.fact}>
            <Icon name="building" size={14} color="onAccent" />
            <Text
              variant="callout"
              tone="onInk"
              numberOfLines={1}
              style={styles.shrink}
            >
              {item.municipalityName}
            </Text>
          </View>
        </View>
        <View style={styles.line}>
          <Text variant="callout" tone="onInk" style={styles.flex}>
            {ago(item.createdAt)}
          </Text>
          <View style={styles.count}>
            <Icon
              name="heart"
              size={14}
              color="onAccent"
              filled={item.supported}
            />
            <Text variant="callout" tone="onInk" tabular numberOfLines={1}>
              {format.number(item.supportCount)}
            </Text>
          </View>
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
  transparent: { backgroundColor: "transparent" },
  glyph: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
    paddingBottom: FEATURE_HEIGHT * 0.35,
  },
  scrim: { position: "absolute", left: 0, right: 0, bottom: 0, height: "75%" },
  status: { alignSelf: "flex-start", margin: space.md, marginBottom: "auto" },
  caption: { padding: space.md, gap: space.xs },
  line: { flexDirection: "row", alignItems: "center", gap: 6 },
  facts: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: space.sm + 4,
    rowGap: space.xxs,
  },
  fact: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    maxWidth: "100%",
  },
  shrink: { flexShrink: 1 },
  flex: { flex: 1 },
  count: { flexDirection: "row", alignItems: "center", gap: 4 },
});

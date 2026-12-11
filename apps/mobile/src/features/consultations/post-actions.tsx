import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useFormatter, useTranslations } from "use-intl";
import { ContentMenu } from "@/features/safety/content-menu";
import { Figure } from "@/ui/figure";
import { Icon } from "@/ui/icon";
import { ICONS } from "@/ui/icon-names";
import { PressableScale } from "@/ui/pressable";
import { IconButton } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { radius, space, TOUCH, useTheme } from "@/ui/theme";
import { shareConsultation } from "./share";

type PostActionsProps = {
  slug: string;
  supported: boolean;
  supportCount: number;
  /** Official replies; the pill shows only above zero. */
  replies: number;
  onSupport: () => void;
};

/**
 * The second row of a feed card: the support pill ("Apoyar 8", "Apoyada 9"),
 * the ayuntamiento's replies when there are any (they open the case at its
 * answers), share, and the "..." menu at the trailing edge. It wraps at large
 * text sizes rather than clipping.
 */
export function PostActions({
  slug,
  supported,
  supportCount,
  replies,
  onSupport,
}: PostActionsProps) {
  const t = useTranslations("consultations");
  const tc = useTranslations("common");
  const format = useFormatter();
  const { colors } = useTheme();
  const share = () => void shareConsultation(slug);
  return (
    <View style={styles.row}>
      <SupportPill
        id={slug}
        supported={supported}
        count={supportCount}
        onPress={onSupport}
      />
      {replies > 0 ? (
        <PressableScale
          onPress={() =>
            router.push({
              pathname: "/consultation/[slug]",
              params: { slug, official: "1" },
            })
          }
          accessibilityRole="button"
          accessibilityLabel={t("responses", { count: replies })}
          style={[styles.pill, { backgroundColor: colors.paper3 }]}
          testID="post-reply"
        >
          <Icon name="landmark" size={18} color="text" weight="semibold" />
          <Text variant="heading" tabular numberOfLines={1}>
            {format.number(replies)}
          </Text>
        </PressableScale>
      ) : null}
      <IconButton icon="share" label={tc("share")} onPress={share} size={40} />
      <View style={styles.spacer} />
      <ContentMenu target={{ kind: "consultation", ref: slug }} />
    </View>
  );
}

/**
 * Your voice on a case: a verb and the count, rolling when it changes. At rest
 * a quiet grey pill; supported, the soft pine fill with a pine ring, the glyph
 * turns solid and (iOS) bounces once.
 */
function SupportPill({
  id,
  supported,
  count,
  onPress,
}: {
  id: string;
  supported: boolean;
  count: number;
  onPress: () => void;
}) {
  const t = useTranslations("consultations");
  const { colors } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: supported }}
      accessibilityLabel={`${supported ? t("supported") : t("support")}, ${t("supports", { count })}`}
      style={[
        styles.pill,
        {
          backgroundColor: supported ? colors.brandSoft : colors.paper3,
          borderColor: supported ? colors.accentInk : "transparent",
        },
      ]}
      testID="post-support"
    >
      <SupportGlyph id={id} supported={supported} />
      <Text
        variant="heading"
        numberOfLines={1}
        tone={supported ? "accent" : "primary"}
      >
        {supported ? t("supported") : t("support")}
      </Text>
      <Figure
        value={count}
        id={id}
        size="inline"
        tone={supported ? "accent" : "default"}
      />
    </PressableScale>
  );
}

/**
 * The support glyph. On iOS it bounces once when support turns on for the
 * same case; never on mount, on a recycled row, or when it turns off.
 */
function SupportGlyph({ id, supported }: { id: string; supported: boolean }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const [seen, setSeen] = useState({ id, supported, bounce: false });
  if (seen.id !== id || seen.supported !== supported) {
    setSeen({
      id,
      supported,
      bounce: seen.id === id && supported && !seen.supported,
    });
  }
  const tint = supported ? colors.accentInk : colors.textSecondary;
  if (Platform.OS !== "ios") {
    return (
      <Icon
        name="heartHandshake"
        size={18}
        color={tint}
        weight="semibold"
        filled={supported}
      />
    );
  }
  const symbol = ICONS.heartHandshake;
  return (
    <SymbolView
      name={supported ? symbol.iosFilled : symbol.ios}
      size={18}
      weight="semibold"
      tintColor={tint}
      type="monochrome"
      animationSpec={
        seen.bounce && !reduced
          ? { effect: { type: "bounce", wholeSymbol: true } }
          : undefined
      }
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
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
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: TOUCH,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    borderCurve: "continuous",
    borderWidth: 2,
    borderColor: "transparent",
  },
  spacer: { flexGrow: 1 },
});

import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { GlyphDisc } from "@/ui/category-badge";
import { Icon, type IconName } from "@/ui/icon";
import { ActivityRow } from "@/ui/list";
import { PressableScale } from "@/ui/pressable";
import { Text } from "@/ui/text";
import {
  badgeColors,
  motion,
  PIN_TONES,
  radius,
  raised,
  type Scheme,
  useTheme,
  withAlpha,
} from "@/ui/theme";
import type { DiscoverRoute } from "./data";
import { RouteTrace } from "./route-trace";

export const ROUTE_CARD = {
  width: 300,
  height: 236,
  traceHeight: 96,
  radius: radius.card,
} as const;

const TRACE_INSET = { x: 22, y: 16 } as const;

const DIFFICULTY_INK: Record<
  DiscoverRoute["difficulty"],
  { light: string; dark: string } | "success"
> = {
  easy: "success",
  moderate: { light: "#B87503", dark: "#E6A73C" },
  hard: { light: "#C05532", dark: "#E88263" },
};

function difficultyInk(
  difficulty: DiscoverRoute["difficulty"],
  scheme: Scheme,
  success: string,
): string {
  const ink = DIFFICULTY_INK[difficulty];
  return ink === "success" ? success : ink[scheme];
}

/** One fact of a route as a small chip: its glyph, then the value. */
function MetaChip({
  icon,
  ink,
  wash,
  children,
}: {
  icon: IconName;
  ink: string;
  wash: string;
  children: ReactNode;
}) {
  return (
    <View style={[styles.chip, { backgroundColor: wash }]}>
      <Icon name={icon} size={14} color={ink} />
      <Text variant="callout" weight="600" tabular numberOfLines={1}>
        {children}
      </Text>
    </View>
  );
}

/**
 * A route as a card: its own trace on a trail-green wash, then its name, the
 * difficulty, time and distance as chips, and its town. It opens the route's
 * page.
 */
export function RouteCard({
  route,
  onPress,
  width = ROUTE_CARD.width,
  height = ROUTE_CARD.height,
}: {
  route: DiscoverRoute;
  onPress: () => void;
  width?: number;
  height?: number;
}) {
  const t = useTranslations("discover");
  const format = useFormatter();
  const { colors, scheme } = useTheme();
  const trail = badgeColors(PIN_TONES.trail, scheme);
  const km = format.number(route.distanceMeters / 1000, {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  });
  const minutes = String(Math.round(route.durationMinutes));
  const level = t(`difficulty.${route.difficulty}`);
  const tint = difficultyInk(route.difficulty, scheme, colors.successInk);

  return (
    <PressableScale
      onPress={onPress}
      scaleTo={motion.cardPressScale}
      haptic="none"
      accessibilityRole="button"
      accessibilityLabel={`${route.name}, ${level}, ${t("minutes", { minutes })}, ${t("km", { km })}, ${route.municipalityName}`}
      style={[styles.card, raised(scheme), { width, height }]}
    >
      <View style={[styles.clip, { backgroundColor: colors.card }]}>
        <View style={[styles.band, { backgroundColor: trail.wash }]}>
          <RouteTrace
            path={route.path}
            width={width - TRACE_INSET.x * 2}
            height={ROUTE_CARD.traceHeight - TRACE_INSET.y * 2}
            color={trail.ink}
          />
        </View>
        <View style={styles.body}>
          <Text variant="heading" numberOfLines={2}>
            {route.name}
          </Text>
          <View style={styles.facts}>
            <MetaChip icon="chartBar" ink={tint} wash={withAlpha(tint, 0.14)}>
              {level}
            </MetaChip>
            <MetaChip
              icon="clock"
              ink={colors.textSecondary}
              wash={colors.paper3}
            >
              {t("minutes", { minutes })}
            </MetaChip>
            <MetaChip
              icon="ruler"
              ink={colors.textSecondary}
              wash={colors.paper3}
            >
              {t("km", { km })}
            </MetaChip>
          </View>
          <View style={styles.town}>
            <Icon name="building" size={16} color="textTertiary" />
            <Text variant="callout" tone="secondary" numberOfLines={1}>
              {route.municipalityName}
            </Text>
          </View>
        </View>
      </View>
    </PressableScale>
  );
}

/**
 * A route as a list row, for large text where a shelf of cards would clip:
 * a 72 trail disc, the name, the town, and difficulty, time and distance.
 */
export function RouteRow({
  route,
  onPress,
}: {
  route: DiscoverRoute;
  onPress: () => void;
}) {
  const t = useTranslations("discover");
  const format = useFormatter();
  const km = format.number(route.distanceMeters / 1000, {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  });
  const minutes = String(Math.round(route.durationMinutes));
  const facts = [
    t(`difficulty.${route.difficulty}`),
    t("minutes", { minutes }),
    t("km", { km }),
  ].join(", ");
  return (
    <ActivityRow
      title={route.name}
      meta={`${route.municipalityName}\n${facts}`}
      accessibilityLabel={`${route.name}, ${route.municipalityName}, ${facts}`}
      onPress={onPress}
      leading={<GlyphDisc icon="trail" tone={PIN_TONES.trail} size={72} />}
    />
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: ROUTE_CARD.radius,
    borderCurve: "continuous",
  },
  clip: {
    flex: 1,
    borderRadius: ROUTE_CARD.radius,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  band: {
    height: ROUTE_CARD.traceHeight,
    alignItems: "center",
    justifyContent: "center",
  },
  body: { flex: 1, padding: 14, gap: 8 },
  facts: { flexDirection: "row", gap: 6 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 30,
    paddingHorizontal: 8,
    borderRadius: radius.pill,
    flexShrink: 1,
  },
  town: { flexDirection: "row", alignItems: "center", gap: 4 },
});

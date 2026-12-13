import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { CategoryModel, KindWash, ModelSlot } from "@/ui/category-model";
import { useCoverPhoto } from "@/ui/cover-photo";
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
/** Without a photo, the route's kind stands this large beside its shape. */
const FIGURE = 68;
const FIGURE_GAP = 14;
/** Over a photo the route's shape is a small tile at the band's corner. */
const TRACE_TILE = { size: 52, inset: 10, pad: 8 } as const;
/** A route's photo in a list row at large text. */
const ROW_IMAGE = 72;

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

const CYCLING = /bici|ciclo|cicl|bike|cycl/i;

/** The model a route's kind is drawn with: the bike on two wheels, else the hiker. */
function routeModel(route: DiscoverRoute): string {
  return CYCLING.test(`${route.categoryId} ${route.categoryName}`)
    ? "bike"
    : "footprints";
}

/**
 * A route's picture: its photo edge to edge with its own shape on a small
 * tile at the corner, or, with no photo, a trail-green wash with the walker
 * (or the bike) standing beside the route's own shape, so the band is still a
 * picture of this route and not a photo of somewhere else.
 */
function RouteBand({ route, width }: { route: DiscoverRoute; width: number }) {
  const { colors, scheme } = useTheme();
  const trail = badgeColors(PIN_TONES.trail, scheme);
  const photo = useCoverPhoto(route.imageUrl);
  if (!photo) {
    return (
      <View style={[styles.band, styles.drawn]}>
        <KindWash color={PIN_TONES.trail} />
        <CategoryModel icon={routeModel(route)} size={FIGURE} />
        <RouteTrace
          path={route.path}
          width={width - TRACE_INSET.x * 2 - FIGURE - FIGURE_GAP}
          height={ROUTE_CARD.traceHeight - TRACE_INSET.y * 2}
          color={trail.ink}
        />
      </View>
    );
  }
  return (
    <View style={[styles.band, { backgroundColor: colors.paper3 }]}>
      {photo}
      <View
        style={[
          styles.traceTile,
          raised(scheme),
          { backgroundColor: colors.card },
        ]}
      >
        <RouteTrace
          path={route.path}
          width={TRACE_TILE.size - TRACE_TILE.pad * 2}
          height={TRACE_TILE.size - TRACE_TILE.pad * 2}
          color={trail.ink}
        />
      </View>
    </View>
  );
}

/** A route's photo for a list row, or its kind's model on the trail's wash. */
function RouteThumb({ route }: { route: DiscoverRoute }) {
  const { colors } = useTheme();
  const photo = useCoverPhoto(route.imageUrl);
  return (
    <View
      style={[styles.rowImage, { backgroundColor: colors.paper3 }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {photo ?? <ModelSlot icon={routeModel(route)} color={PIN_TONES.trail} />}
    </View>
  );
}

/**
 * A route as a card: its photo (or the walker beside its own trace on a
 * trail-green wash) with its shape, then its name, the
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
        <RouteBand route={route} width={width} />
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
 * its photo (or its kind's model on the trail's wash), the name, the town, and difficulty, time and distance.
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
      leading={<RouteThumb route={route} />}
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
  drawn: {
    flexDirection: "row",
    justifyContent: "flex-start",
    gap: FIGURE_GAP,
    paddingHorizontal: TRACE_INSET.x,
  },
  traceTile: {
    position: "absolute",
    left: TRACE_TILE.inset,
    bottom: TRACE_TILE.inset,
    width: TRACE_TILE.size,
    height: TRACE_TILE.size,
    borderRadius: radius.option,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  rowImage: {
    width: ROW_IMAGE,
    height: ROW_IMAGE,
    borderRadius: radius.option,
    borderCurve: "continuous",
    overflow: "hidden",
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

import { StyleSheet, View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { PhotoFallback, useCoverPhoto } from "@/ui/cover-photo";
import { Facts, townFact } from "@/ui/facts";
import type { IconName } from "@/ui/icon";
import { ACTIVITY_LEAD, ActivityRow } from "@/ui/list";
import { PressableScale } from "@/ui/pressable";
import { OVER_PHOTO } from "@/ui/surfaces";
import { type BadgeTone, StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import {
  badgeColors,
  motion,
  PIN_TONES,
  radius,
  raised,
  space,
  useTheme,
} from "@/ui/theme";
import type { DiscoverRoute } from "./data";
import { RouteTrace } from "./route-trace";

export const ROUTE_CARD = {
  width: 300,
  height: 268,
  traceHeight: 96,
  radius: radius.hero,
} as const;

const TRACE_INSET = { x: 22, y: 16 } as const;
/** Without a photo, the route's symbol stands this large beside its shape. */
const FIGURE = 36;
const FIGURE_GAP = 16;
/** Over a photo the route's shape is a small tile at the band's corner. */
const TRACE_TILE = { size: 52, inset: 10, pad: 8 } as const;
/** How hard a route is, as the status tag every other state in the app uses. */
const DIFFICULTY: Record<DiscoverRoute["difficulty"], BadgeTone> = {
  easy: "success",
  moderate: "warning",
  hard: "danger",
};

const CYCLING = /bici|ciclo|cicl|bike|cycl/i;

/** The symbol a route's kind is drawn with: the bike on two wheels, else the trail. */
function routeIcon(route: DiscoverRoute): IconName {
  return CYCLING.test(`${route.categoryId} ${route.categoryName}`)
    ? "bike"
    : "trail";
}

/**
 * A route's picture: its photo edge to edge (shimmering while it loads) with
 * its own shape on a small tile at the corner, or, with no photo (or a broken
 * one), the trail's symbol beside the route's own shape on a quiet neutral
 * surface, so the band is still a picture of this route and not a photo of
 * somewhere else.
 */
function RouteBand({ route, width }: { route: DiscoverRoute; width: number }) {
  const { colors, scheme } = useTheme();
  const trail = badgeColors(PIN_TONES.trail, scheme);
  const photo = useCoverPhoto(route.imageUrl, { shimmer: true });
  if (!photo) {
    return (
      <View style={styles.band}>
        <PhotoFallback
          icon={routeIcon(route)}
          color={PIN_TONES.trail}
          glyph={FIGURE}
          style={styles.drawn}
        >
          <RouteTrace
            path={route.path}
            width={width - TRACE_INSET.x * 2 - FIGURE - FIGURE_GAP}
            height={ROUTE_CARD.traceHeight - TRACE_INSET.y * 2}
            color={trail.ink}
          />
        </PhotoFallback>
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
          // Where the shadow is gone (dark) the tile keeps an edge over the photo.
          scheme === "dark" && {
            borderWidth: 1,
            borderColor: OVER_PHOTO.edge,
          },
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

/** A route's photo for a list row, or the trail's symbol on a neutral surface. */
function RouteThumb({ route }: { route: DiscoverRoute }) {
  const photo = useCoverPhoto(route.imageUrl, { shimmer: true });
  return (
    <View
      style={styles.rowImage}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {photo ?? (
        <PhotoFallback icon={routeIcon(route)} color={PIN_TONES.trail} />
      )}
    </View>
  );
}

/**
 * A route as a card: its photo (or the trail's symbol beside its own trace
 * on a neutral surface) with its shape, then its name, the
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

  return (
    <PressableScale
      onPress={onPress}
      scaleTo={motion.cardPressScale}
      haptic="none"
      testID={`discover-route-${route.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${route.name}, ${level}, ${t("minutes", { minutes })}, ${t("km", { km })}, ${route.municipalityName}`}
      style={[styles.card, raised(scheme), { width, height }]}
    >
      <View style={[styles.clip, { backgroundColor: colors.card }]}>
        <RouteBand route={route} width={width} />
        <View style={styles.body}>
          <Text variant="title3" weight="700" numberOfLines={2}>
            {route.name}
          </Text>
          <View style={styles.level}>
            <StatusTag
              label={level}
              tone={DIFFICULTY[route.difficulty]}
              icon="chartBar"
            />
          </View>
          <Facts
            tone="secondary"
            facts={[
              { text: t("minutes", { minutes }), icon: "clock" },
              { text: t("km", { km }), icon: "ruler" },
              townFact(route.municipalityName),
            ]}
          />
        </View>
      </View>
    </PressableScale>
  );
}

/**
 * A route as a list row, for large text where a shelf of cards would clip:
 * its photo (or the trail's symbol), the name, the town, and difficulty,
 * time and distance.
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
  const level = t(`difficulty.${route.difficulty}`);
  const spoken = [level, t("minutes", { minutes }), t("km", { km })].join(", ");
  return (
    <ActivityRow
      testID={`discover-route-${route.id}`}
      title={route.name}
      facts={[
        townFact(route.municipalityName),
        { text: level, icon: "chartBar" },
        { text: t("minutes", { minutes }), icon: "clock" },
        { text: t("km", { km }), icon: "ruler" },
      ]}
      accessibilityLabel={`${route.name}, ${route.municipalityName}, ${spoken}`}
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
    width: ACTIVITY_LEAD,
    height: ACTIVITY_LEAD,
    borderRadius: radius.option,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  body: { flex: 1, padding: space.md, gap: space.sm },
  // The level and the facts rest on the card's bottom edge with the same
  // inset as the top: room left over by a one-line fact row goes above them,
  // not under them.
  level: { flexDirection: "row", marginTop: "auto" },
});

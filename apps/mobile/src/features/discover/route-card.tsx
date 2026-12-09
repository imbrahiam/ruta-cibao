import { ChartNoAxesColumn, Clock, MapPin, Ruler } from "lucide-react-native";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { Icon } from "@/ui/icon";
import { PressableScale } from "@/ui/pressable";
import { Text } from "@/ui/text";
import {
  badgeColors,
  motion,
  PIN_TONES,
  type Scheme,
  useTheme,
} from "@/ui/theme";
import type { DiscoverRoute } from "./data";
import { RouteTrace } from "./route-trace";

export const ROUTE_CARD = {
  width: 260,
  height: 206,
  traceHeight: 92,
  radius: 16,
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

function Fact({
  icon,
  color,
  children,
}: {
  icon: typeof Clock;
  color: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.fact}>
      <Icon as={icon} size={14} color={color} />
      {children}
    </View>
  );
}

/**
 * A route as a card: its own trace on a trail-green wash, then its name, the
 * difficulty, time and distance, and its town.
 */
export function RouteCard({
  route,
  onPress,
}: {
  route: DiscoverRoute;
  onPress: () => void;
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
      accessibilityHint={t("openMap")}
      style={[
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: colors.line,
        },
      ]}
    >
      <View style={[styles.band, { backgroundColor: trail.wash }]}>
        <RouteTrace
          path={route.path}
          width={ROUTE_CARD.width - TRACE_INSET.x * 2}
          height={ROUTE_CARD.traceHeight - TRACE_INSET.y * 2}
          color={trail.ink}
        />
      </View>
      <View style={styles.body}>
        <Text variant="heading" numberOfLines={2}>
          {route.name}
        </Text>
        <View style={styles.facts}>
          <Fact icon={ChartNoAxesColumn} color={tint}>
            <Text variant="callout" tone="secondary" numberOfLines={1}>
              {level}
            </Text>
          </Fact>
          <Fact icon={Clock} color={colors.textTertiary}>
            <Text variant="callout" tone="secondary" numberOfLines={1}>
              {t("minutes", { minutes })}
            </Text>
          </Fact>
          <Fact icon={Ruler} color={colors.textTertiary}>
            <Text variant="callout" tone="secondary" numberOfLines={1}>
              {t("km", { km })}
            </Text>
          </Fact>
        </View>
        <Fact icon={MapPin} color={colors.textTertiary}>
          <Text variant="callout" tone="tertiary" numberOfLines={1}>
            {route.municipalityName}
          </Text>
        </Fact>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    width: ROUTE_CARD.width,
    height: ROUTE_CARD.height,
    borderRadius: ROUTE_CARD.radius,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  band: {
    height: ROUTE_CARD.traceHeight,
    alignItems: "center",
    justifyContent: "center",
  },
  body: { flex: 1, paddingHorizontal: 16, paddingVertical: 12, gap: 4 },
  facts: { flexDirection: "row", gap: 10, alignItems: "center" },
  fact: { flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1 },
});

import { router } from "expo-router";
import {
  BedDouble,
  ChevronRight,
  Clock,
  Droplets,
  Footprints,
  Gauge,
  Map as MapIcon,
  ParkingCircle,
  Ruler,
  ShieldAlert,
  Toilet,
  Utensils,
} from "lucide-react-native";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { ContentMenu } from "@/features/safety/content-menu";
import { Button } from "@/ui/button";
import { GlyphDisc } from "@/ui/category-badge";
import { Facts, townFact } from "@/ui/facts";
import { Icon } from "@/ui/icon";
import { PressableScale } from "@/ui/pressable";
import { SheetHeader } from "@/ui/sheet-header";
import { Card } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { PIN_TONES, radius, space, TOUCH, useTheme } from "@/ui/theme";
import { type EcoRoute, type PlaceFeature, placePoint } from "./data";
import { ExternalDirectionsButton } from "./external-directions";
import { StopDisc } from "./markers";
import { type TrailStop, trailStops } from "./trail-stops";

const SERVICES = {
  water: Droplets,
  food: Utensils,
  lodging: BedDouble,
  guide: Footprints,
  parking: ParkingCircle,
  restrooms: Toilet,
} as const;

export function useTrailStops(
  route: EcoRoute | null,
  places: readonly PlaceFeature[],
) {
  return useMemo(
    () =>
      route
        ? trailStops(
            route,
            places.map((feature) => ({
              ...placePoint(feature),
              id: feature.properties.id,
              name: feature.properties.name,
              categoryId: feature.properties.category,
            })),
          )
        : [],
    [route, places],
  );
}

export function RouteContent({
  route,
  stops,
  onPlace,
  onClose,
}: {
  route: EcoRoute;
  stops: readonly TrailStop[];
  onPlace: (id: string) => void;
  onClose?: () => void;
}) {
  const t = useTranslations("routes");
  const preview = Boolean(onClose);
  const facts = (
    <Facts
      facts={[{ text: route.categoryName }, townFact(route.municipalityName)]}
    />
  );
  const start = route.path[0];
  const placesCount = stops.length - 2;
  const services = <RouteServices route={route} />;

  const content = (
    <>
      {onClose ? (
        <>
          <SheetHeader
            title={route.name}
            onClose={onClose}
            leading={
              <GlyphDisc icon={Footprints} tint={PIN_TONES.trail} size={44} />
            }
          />
          {facts}
        </>
      ) : (
        <View style={styles.block}>
          <Text variant="title1" accessibilityRole="header">
            {route.name}
          </Text>
          {facts}
        </View>
      )}
      <RouteFacts route={route} />
      {start ? (
        <ExternalDirectionsButton
          point={start}
          name={route.name}
          label={t("toStart")}
        />
      ) : null}
      {preview ? services : null}
      {stops.length ? (
        <View style={styles.block}>
          <View style={styles.heading}>
            <Text variant="title3" accessibilityRole="header">
              {t("stops")}
            </Text>
            {placesCount > 0 ? (
              <Text variant="callout" tone="secondary">
                {t("stopsCount", { count: placesCount })}
              </Text>
            ) : null}
          </View>
          <StopTimeline stops={stops} preview={preview} onPlace={onPlace} />
          {preview ? (
            <Button
              label={t("seeRoute")}
              icon={MapIcon}
              variant="secondary"
              block
              onPress={() =>
                router.push({
                  pathname: "/route/[id]",
                  params: { id: route.id },
                })
              }
            />
          ) : null}
        </View>
      ) : null}
      {preview ? null : services}
      {route.description ? (
        <Text tone="secondary">{route.description}</Text>
      ) : null}
      <Card style={styles.block}>
        <Facts
          facts={[{ icon: ShieldAlert, text: t("safetyTitle") }]}
          variant="headline"
          tone="primary"
        />
        <Text tone="secondary">{t("safetyBody")}</Text>
      </Card>
    </>
  );
  return onClose ? (
    <View style={styles.content}>
      {content}
      <View style={styles.menu}>
        <ContentMenu
          target={{ kind: "route", ref: route.id }}
          onHidden={onClose}
        />
      </View>
    </View>
  ) : (
    content
  );
}

function RouteFacts({ route }: { route: EcoRoute }) {
  const t = useTranslations();
  const format = useFormatter();
  const hours = Math.floor(route.durationMinutes / 60);
  const minutes = Math.round(route.durationMinutes - hours * 60);
  const facts = [
    {
      icon: Ruler,
      label: t("routes.distance"),
      value: t("directions.distanceKilometers", {
        distance: format.number(route.distanceMeters / 1000, {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        }),
      }),
    },
    {
      icon: Clock,
      label: t("routes.duration"),
      value: hours
        ? t("explore.duration", { hours, minutes }).trim()
        : t("directions.durationMinutes", { minutes }),
    },
    {
      icon: Gauge,
      label: t("routes.difficulty"),
      value: t(`explore.difficulty.${route.difficulty}`),
    },
  ];
  return (
    <Card style={styles.facts}>
      {facts.map(({ icon, label, value }) => (
        <View
          key={label}
          style={styles.fact}
          accessible
          accessibilityLabel={`${label}, ${value}`}
        >
          <Icon as={icon} size={19} color="accent" />
          <Text variant="headline">{value}</Text>
          <Text variant="callout" tone="secondary" align="center">
            {label}
          </Text>
        </View>
      ))}
    </Card>
  );
}

function RouteServices({ route }: { route: EcoRoute }) {
  const t = useTranslations("routes");
  const { colors } = useTheme();
  if (!route.services.length) return null;
  return (
    <View style={styles.block}>
      <Text variant="headline" accessibilityRole="header">
        {t("services")}
      </Text>
      <View style={styles.facts}>
        {route.services.map((service) => (
          <View
            key={service}
            style={[styles.service, { backgroundColor: colors.paper2 }]}
          >
            <Icon as={SERVICES[service]} size={23} color="accent" />
            <Text variant="callout" align="center">
              {t(`service.${service}`)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function StopTimeline({
  stops,
  preview,
  onPlace,
}: {
  stops: readonly TrailStop[];
  preview: boolean;
  onPlace: (id: string) => void;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const { colors } = useTheme();
  const shown = stops
    .map((stop, index) => ({ stop, index }))
    .filter(
      ({ index }) =>
        !preview ||
        stops.length <= 5 ||
        index < 3 ||
        index === stops.length - 1,
    );

  return (
    <View>
      {shown.map(({ stop, index }, row) => {
        const name =
          stop.name ?? t(stop.kind === "start" ? "routes.start" : "routes.end");
        const distance =
          stop.along < 1000
            ? t("directions.distanceMeters", {
                distance: Math.round(stop.along / 10) * 10,
              })
            : t("directions.distanceKilometers", {
                distance: format.number(stop.along / 1000, {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                }),
              });
        const caption =
          stop.kind !== "start"
            ? t("routes.fromStart", { distance })
            : stop.name
              ? t("routes.start")
              : null;
        const content = (
          <>
            <View style={styles.rail}>
              <StopDisc stop={stop} index={index} size={30} />
              {row < shown.length - 1 ? (
                <View
                  style={[styles.line, { backgroundColor: colors.paper3 }]}
                />
              ) : null}
            </View>
            <View style={styles.stopCopy}>
              <Text variant="bodyStrong">{name}</Text>
              {caption ? (
                <Text variant="callout" tone="secondary">
                  {caption}
                </Text>
              ) : null}
            </View>
            {stop.placeId ? (
              <Icon as={ChevronRight} size={18} color="textTertiary" />
            ) : null}
          </>
        );
        const placeId = stop.placeId;
        return placeId ? (
          <PressableScale
            key={stop.id}
            onPress={() => onPlace(placeId)}
            accessibilityRole="button"
            accessibilityLabel={[name, caption].filter(Boolean).join(", ")}
            style={styles.stop}
          >
            {content}
          </PressableScale>
        ) : (
          <View key={stop.id} style={styles.stop}>
            {content}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.md },
  block: { gap: space.sm },
  facts: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  fact: { flexGrow: 1, minWidth: 72, alignItems: "center", gap: space.xs },
  service: {
    minWidth: 82,
    padding: space.sm,
    borderRadius: radius.card,
    alignItems: "center",
    gap: space.xs,
  },
  heading: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
  },
  stop: {
    minHeight: TOUCH,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.sm,
  },
  rail: { alignItems: "center", alignSelf: "stretch" },
  line: { width: 2, flex: 1 },
  stopCopy: {
    flex: 1,
    gap: space.xs,
    paddingTop: space.xs,
    paddingBottom: space.md,
  },
  menu: { alignSelf: "flex-end" },
});

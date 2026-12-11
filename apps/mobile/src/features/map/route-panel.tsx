import { router } from "expo-router";
import {
  BedDouble,
  ChevronRight,
  Clock,
  Droplets,
  Footprints,
  Gauge,
  Map as MapIcon,
  MapPin,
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
import { PillButton } from "@/ui/button";
import { GlyphDisc } from "@/ui/category-badge";
import { Icon } from "@/ui/icon";
import { ActivityRow, GroupHeader, Row, RowGroup } from "@/ui/list";
import { SheetHeader } from "@/ui/sheet-header";
import { Card } from "@/ui/surfaces";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { space } from "@/ui/theme";
import { type EcoRoute, type PlaceFeature, placePoint } from "./data";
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
  const tags = (
    <View style={styles.row}>
      <StatusTag label={route.categoryName} icon={Footprints} tone="accent" />
      <StatusTag label={route.municipalityName} icon={MapPin} />
    </View>
  );
  const placesCount = stops.length - 2;
  const services = <RouteServices route={route} />;

  const content = (
    <>
      {onClose ? (
        <SheetHeader title={route.name} onClose={onClose} />
      ) : (
        <Text variant="sheetTitle" accessibilityRole="header">
          {route.name}
        </Text>
      )}
      {tags}
      <RouteFacts route={route} />
      {preview ? services : null}
      {stops.length ? (
        <View style={styles.block}>
          <GroupHeader title={t("stops")} first />
          {placesCount > 0 ? (
            <Text variant="callout" tone="secondary">
              {t("stopsCount", { count: placesCount })}
            </Text>
          ) : null}
          <StopTimeline stops={stops} preview={preview} onPlace={onPlace} />
          {preview ? (
            <PillButton
              label={t("seeRoute")}
              icon={MapIcon}
              kind="quiet"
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
      <RowGroup>
        <Row icon={ShieldAlert} title={t("safetyTitle")} />
        <Text tone="secondary" style={styles.safety}>
          {t("safetyBody")}
        </Text>
      </RowGroup>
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
  const rounded = Math.round(route.durationMinutes);
  const hours = Math.floor(rounded / 60);
  const minutes = rounded % 60;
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
      figure: true,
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
      {facts.map(({ icon, label, value, figure }) => (
        <View
          key={label}
          style={styles.fact}
          accessible
          accessibilityLabel={`${label}, ${value}`}
        >
          <GlyphDisc icon={icon} tint="brand" />
          <Text
            variant={figure ? "figureSm" : "heading"}
            tabular
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.82}
          >
            {value}
          </Text>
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
  if (!route.services.length) return null;
  return (
    <View style={styles.block}>
      <GroupHeader title={t("services")} first />
      <View style={styles.row}>
        {route.services.map((service) => (
          <StatusTag
            key={service}
            icon={SERVICES[service]}
            label={t(`service.${service}`)}
          />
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
    <RowGroup>
      {shown.map(({ stop, index }) => {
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
        const placeId = stop.placeId;
        return (
          <View key={stop.id} style={styles.stop}>
            <ActivityRow
              title={name}
              meta={caption ?? undefined}
              leading={<StopDisc stop={stop} index={index} size={48} />}
              trailing={
                placeId ? (
                  <Icon as={ChevronRight} size={18} color="textSecondary" />
                ) : undefined
              }
              onPress={placeId ? () => onPlace(placeId) : undefined}
            />
          </View>
        );
      })}
    </RowGroup>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.md },
  block: { gap: space.sm },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.sm,
  },
  facts: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-start",
    gap: space.sm,
  },
  fact: { flexGrow: 1, minWidth: 72, alignItems: "center", gap: space.xs },
  stop: { paddingHorizontal: space.md },
  safety: { paddingHorizontal: space.md, paddingBottom: space.md },
  menu: { alignSelf: "flex-end" },
});

import { router } from "expo-router";
import { type ReactNode, useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { ContentMenu } from "@/features/safety/content-menu";
import { PillButton } from "@/ui/button";
import { GlyphDisc } from "@/ui/category-badge";
import { Icon, type IconName } from "@/ui/icon";
import { ActivityRow, GroupHeader, Row, RowGroup } from "@/ui/list";
import { SheetHeader } from "@/ui/sheet-header";
import { Card, IconButton } from "@/ui/surfaces";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { PIN_TONES, space, useTheme } from "@/ui/theme";
import { type EcoRoute, type PlaceFeature, placePoint } from "./data";
import { ExternalDirectionsButton } from "./external-directions";
import { StopDisc } from "./markers";
import { type TrailStop, trailStops } from "./trail-stops";
import { useShareTarget } from "./use-share-target";

const SERVICES = {
  water: "droplets",
  food: "utensils",
  lodging: "bedDouble",
  guide: "trail",
  parking: "parking",
  restrooms: "toilet",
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

/**
 * The fixed top of a route's map sheet: its name and the way out, where it
 * is, and what you can do (directions to the start first).
 */
export function RouteSheetHeader({
  route,
  onClose,
}: {
  route: EcoRoute;
  onClose: () => void;
}) {
  const t = useTranslations("routes");
  const shareTarget = useShareTarget();
  const start = route.path[0];
  return (
    <View style={styles.content}>
      <SheetHeader title={route.name} onClose={onClose} />
      <RouteTags route={route} />
      <View style={styles.actions}>
        {start ? (
          <View style={styles.grow}>
            <ExternalDirectionsButton
              point={start}
              name={route.name}
              label={t("toStart")}
            />
          </View>
        ) : null}
        <IconButton
          {...shareTarget(route.name, { kind: "route", ref: route.id })}
          size={52}
        />
        <ContentMenu
          target={{ kind: "route", ref: route.id }}
          size={52}
          onHidden={onClose}
        />
      </View>
    </View>
  );
}

const CYCLING = /bici|ciclo|cicl|bike|cycl/i;

/** Routes on two wheels get the bike; every other route kind the hiker. */
function routeIcon(route: EcoRoute): IconName {
  return CYCLING.test(`${route.categoryId} ${route.categoryName}`)
    ? "bike"
    : "trail";
}

function RouteTags({ route }: { route: EcoRoute }) {
  return (
    <View style={styles.row}>
      <StatusTag
        label={route.categoryName}
        icon={routeIcon(route)}
        tone="accent"
      />
      <StatusTag label={route.municipalityName} icon="building" />
    </View>
  );
}

/**
 * A route's facts, services, stops and safety note. On its page it starts
 * with the name, tags and `actions`; in the map sheet (`preview`) those live in the
 * sheet's fixed header and the stops are shortened.
 */
export function RouteContent({
  route,
  stops,
  onPlace,
  preview = false,
  actions,
  onDetails,
}: {
  route: EcoRoute;
  stops: readonly TrailStop[];
  onPlace: (id: string) => void;
  preview?: boolean;
  /** On the page: the action tiles, right under the name and tags. */
  actions?: ReactNode;
  /** In the map sheet: open the route's page. */
  onDetails?: () => void;
}) {
  const t = useTranslations("routes");
  const tm = useTranslations("map");
  const placesCount = stops.length - 2;
  const services = <RouteServices route={route} />;

  return (
    <>
      {preview ? null : (
        <>
          <Text variant="sheetTitle" accessibilityRole="header">
            {route.name}
          </Text>
          <RouteTags route={route} />
          {actions}
        </>
      )}
      <RouteFacts route={route} />
      {preview ? (
        <PillButton
          label={tm("details")}
          icon="chevronRight"
          kind="tonal"
          onPress={
            onDetails ??
            (() =>
              router.push({
                pathname: "/route/[id]",
                params: { id: route.id },
              }))
          }
        />
      ) : null}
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
        </View>
      ) : null}
      {preview ? null : services}
      {route.description ? (
        <Text tone="secondary">{route.description}</Text>
      ) : null}
      <RowGroup>
        <Row icon="shieldAlert" title={t("safetyTitle")} />
        <Text tone="secondary" style={styles.safety}>
          {t("safetyBody")}
        </Text>
      </RowGroup>
    </>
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
      icon: "ruler" as const,
      label: t("routes.distance"),
      value: t("directions.distanceKilometers", {
        distance: format.number(route.distanceMeters / 1000, {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        }),
      }),
    },
    {
      icon: "clock" as const,
      label: t("routes.duration"),
      value: hours
        ? t("explore.duration", { hours, minutes }).trim()
        : t("directions.durationMinutes", { minutes }),
    },
    {
      icon: "gauge" as const,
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
          <GlyphDisc icon={icon} tint="brand" />
          <Text
            variant="title"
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

/**
 * The route's first and last stop in the list: the numbered stops' own disc
 * (white, ringed in the trail's green), with the flag or the finish inside.
 */
function EndpointDisc({
  kind,
  size,
}: {
  kind: TrailStop["kind"];
  size: number;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.endpoint,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.onPin,
          borderColor: PIN_TONES.trail,
        },
      ]}
    >
      <Icon
        name={kind === "start" ? "flag" : "goal"}
        size={Math.round(size * 0.5)}
        color={PIN_TONES.trail}
        weight="semibold"
      />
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
              leading={
                stop.kind === "place" ? (
                  <StopDisc stop={stop} index={index} size={48} />
                ) : (
                  <EndpointDisc kind={stop.kind} size={48} />
                )
              }
              trailing={
                placeId ? (
                  <Icon name="chevronRight" size={18} color="textSecondary" />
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
  endpoint: {
    borderWidth: 2.5,
    margin: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  safety: { paddingHorizontal: space.md, paddingBottom: space.md },
  actions: { flexDirection: "row", alignItems: "center", gap: space.sm },
  grow: { flex: 1 },
});

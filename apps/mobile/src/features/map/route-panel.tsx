import { type ReactNode, useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { RouteActions } from "@/features/places/place-sections";
import { ContentMenu } from "@/features/safety/content-menu";
import { PillButton } from "@/ui/button";
import { GlyphDisc } from "@/ui/category-badge";
import { Icon, type IconName } from "@/ui/icon";
import { ActivityRow, GroupHeader, RowGroup } from "@/ui/list";
import { SheetHeader } from "@/ui/sheet-header";
import { Notice } from "@/ui/states";
import { Card } from "@/ui/surfaces";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import {
  CONTROL_CAP,
  PIN_TONES,
  space,
  useLargeText,
  useTheme,
} from "@/ui/theme";
import { type EcoRoute, type PlaceFeature, placePoint } from "./data";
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
 * The fixed top of a route's map sheet: its name, the "…" menu and the way
 * out, where it is, and what you can do (directions to the start first), in
 * the same tiles as a place's.
 */
export function RouteSheetHeader({
  route,
  onClose,
}: {
  route: EcoRoute;
  onClose: () => void;
}) {
  const shareTarget = useShareTarget();
  const share = shareTarget(route.name, { kind: "route", ref: route.id });
  const start = route.path[0];
  return (
    <View style={styles.content}>
      <SheetHeader
        title={route.name}
        onClose={onClose}
        trailing={
          <ContentMenu
            target={{ kind: "route", ref: route.id }}
            onHidden={onClose}
            variant="glass"
          />
        }
      />
      <RouteTags route={route} />
      {start ? (
        <RouteActions
          start={start}
          name={route.name}
          onShare={share.onPress}
          sheet
        />
      ) : null}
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
  /** In the map sheet: open the route's page (the sheet's one way there). */
  onDetails?: () => void;
}) {
  const t = useTranslations("routes");
  const tm = useTranslations("map");
  const format = useFormatter();
  const placesCount = stops.length - 2;
  const services = <RouteServices route={route} />;
  // In the map sheet (white, like a card) blocks rest on the quiet grey.
  const fill = preview ? "paper3" : "card";

  return (
    <>
      {preview ? null : (
        <>
          <Text variant="headline" accessibilityRole="header">
            {route.name}
          </Text>
          <RouteTags route={route} />
          {actions}
        </>
      )}
      <RouteFacts route={route} fill={fill} />
      {preview && onDetails ? (
        <PillButton
          label={tm("details")}
          icon="chevronRight"
          kind="tonal"
          onPress={onDetails}
          testID="route-details"
        />
      ) : null}
      {preview ? services : null}
      {stops.length ? (
        <View>
          <GroupHeader
            title={t("stops")}
            first
            trailing={
              placesCount > 0 ? (
                <View
                  accessible
                  accessibilityLabel={t("stopsCount", { count: placesCount })}
                >
                  <Text variant="callout" tone="secondary" tabular>
                    {format.number(placesCount)}
                  </Text>
                </View>
              ) : undefined
            }
          />
          <StopTimeline
            stops={stops}
            preview={preview}
            onPlace={onPlace}
            fill={fill}
          />
        </View>
      ) : null}
      {preview ? null : services}
      {route.description ? (
        <Text variant="lead">{route.description}</Text>
      ) : null}
      <Notice
        icon="shieldAlert"
        tone="warning"
        title={t("safetyTitle")}
        body={t("safetyBody")}
        fill={fill}
      />
    </>
  );
}

function RouteFacts({
  route,
  fill,
}: {
  route: EcoRoute;
  fill: "card" | "paper3";
}) {
  const t = useTranslations();
  const format = useFormatter();
  const large = useLargeText();
  const rounded = Math.round(route.durationMinutes);
  const hours = Math.floor(rounded / 60);
  const minutes = rounded % 60;
  const facts = [
    {
      icon: "distance" as const,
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
  if (large) {
    // Large text: a line each, the glyph and label on the left and the value
    // on the right edge, so no value is squeezed into a third of the width.
    return (
      <Card style={styles.factRows} fill={fill}>
        {facts.map(({ icon, label, value }) => (
          <View
            key={label}
            style={styles.factRow}
            accessible
            accessibilityLabel={`${label}, ${value}`}
          >
            <GlyphDisc icon={icon} />
            <Text variant="bodyStrong" style={styles.factLabel}>
              {label}
            </Text>
            <Text variant="bodyStrong" tabular align="right">
              {value}
            </Text>
          </View>
        ))}
      </Card>
    );
  }
  return (
    <Card style={styles.facts} fill={fill}>
      {facts.map(({ icon, label, value }) => (
        <View
          key={label}
          style={styles.fact}
          accessible
          accessibilityLabel={`${label}, ${value}`}
        >
          <GlyphDisc icon={icon} />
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
    <View>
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
 * A stop's disc in the list, ringed in the trail's green: its number, or the
 * flag or the finish at either end. White in light, like the map's discs; in
 * dark a soft brand fill with mint ink, so it does not glare on the page.
 */
function ListStopDisc({
  stop,
  index,
  size,
}: {
  stop: TrailStop;
  index: number;
  size: number;
}) {
  const { colors, scheme } = useTheme();
  const dark = scheme === "dark";
  const ink = dark ? colors.accentInk : PIN_TONES.trail;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.disc,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: dark ? colors.brandSoft : colors.onPin,
          borderColor: PIN_TONES.trail,
        },
      ]}
    >
      {stop.kind === "place" ? (
        <Text
          variant="title"
          weight="700"
          tabular
          maxFontSizeMultiplier={CONTROL_CAP}
          style={{ color: ink }}
        >
          {index}
        </Text>
      ) : (
        <Icon
          name={stop.kind === "start" ? "flag" : "goal"}
          size={Math.round(size * 0.5)}
          color={ink}
          weight="semibold"
        />
      )}
    </View>
  );
}

function StopTimeline({
  stops,
  preview,
  onPlace,
  fill,
}: {
  stops: readonly TrailStop[];
  preview: boolean;
  onPlace: (id: string) => void;
  fill: "card" | "paper3";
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
    <RowGroup fill={fill}>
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
          <View key={stop.id}>
            <ActivityRow
              title={name}
              meta={caption ?? undefined}
              leading={<ListStopDisc stop={stop} index={index} size={48} />}
              trailing={
                placeId ? (
                  <Icon name="chevronRight" size={18} color="textTertiary" />
                ) : undefined
              }
              onPress={placeId ? () => onPlace(placeId) : undefined}
              accessibilityLabel={[name, caption].filter(Boolean).join(", ")}
              accessibilityHint={placeId ? t("routes.stopHint") : undefined}
              testID={`route-stop-${stop.id}`}
            />
          </View>
        );
      })}
    </RowGroup>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.md },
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
  fact: {
    flexGrow: 1,
    flexBasis: 0,
    alignItems: "center",
    gap: space.xs,
  },
  factRows: { gap: space.md },
  factRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  factLabel: { flex: 1 },
  disc: {
    borderWidth: 2.5,
    margin: 3,
    alignItems: "center",
    justifyContent: "center",
  },
});

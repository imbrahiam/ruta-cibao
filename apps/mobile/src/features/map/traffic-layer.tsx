import { Fragment } from "react";
import { Platform } from "react-native";
import { type LatLng, Polyline } from "react-native-maps";
import type { TrafficReport } from "./data";
import { lineCoordinates } from "./geometry";
import {
  signLineColor,
  signStriped,
  TRAFFIC_GROUND,
  TRAFFIC_MARKER_SIZE,
  TrafficMarker,
  trafficSignKind,
} from "./traffic-signs";
import { TrailPath } from "./trail-path";
import { ViewMarker } from "./view-marker";

/** The stretch's line width in points; casings and bands grow from it. */
const WIDTH = 7;
const ANDROID_BARRIER_DASH = [10, 10];
const EDGE = "rgba(43, 43, 46, 0.7)";
const WHITE = "#FFFFFF";

/** Where a notice's markers stand: both ends of a closure, else its point. */
export function trafficMarkerPoints(
  report: TrafficReport,
): Array<{ lng: number; lat: number }> {
  const path = report.path;
  const first = path?.[0];
  const last = path?.[path.length - 1];
  const kind = trafficSignKind(report.categoryName, report.categoryIcon);
  if (path && path.length > 1 && first && last && signStriped(kind)) {
    return first.lat === last.lat && first.lng === last.lng
      ? [first]
      : [first, last];
  }
  return [{ lng: report.lng, lat: report.lat }];
}

/** `#RRGGBB` at `alpha`. */
function tint(hex: string, alpha: number): string {
  const value = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(value >> 16) & 0xff}, ${(value >> 8) & 0xff}, ${value & 0xff}, ${alpha})`;
}

/**
 * What neighbours report on the roads, drawn on the road itself: a red and
 * white barrier for a closure, water with a wave riding it for a flood, and
 * the hazard's colour on a white edge for the rest, with the illustrated sign
 * standing on it. Only active notices reach here.
 *
 * `stripeMetres` is about ten screen points on the ground at the current
 * zoom, so a barrier's bars and a flood's wave keep their size.
 */
export function TrafficLayer({
  reports,
  selectedId,
  dimmed,
  showMarkers,
  stripeMetres,
  onSelect,
}: {
  reports: readonly TrafficReport[];
  selectedId: string | null;
  /** Something else is in hand: the notices step back to 0.6. */
  dimmed: boolean;
  /** Off while a route's stops take over the markers; the lines stay. */
  showMarkers: boolean;
  stripeMetres: number;
  onSelect: (id: string) => void;
}) {
  return (
    <>
      {reports.map((report) => {
        const kind = trafficSignKind(report.categoryName, report.categoryIcon);
        const color = signLineColor(kind);
        const path = report.path && report.path.length > 1 ? report.path : null;
        const coordinates = path ? lineCoordinates(path) : null;
        const select = () => onSelect(report.id);
        const selected = report.id === selectedId;
        const aside = dimmed && !selected;
        return (
          <Fragment key={report.id}>
            {coordinates && path ? (
              <StretchLines
                id={report.id}
                path={path}
                coordinates={coordinates}
                color={color}
                striped={signStriped(kind)}
                flood={kind === "flood"}
                stripeMetres={stripeMetres}
                onPress={select}
              />
            ) : null}
            {showMarkers
              ? trafficMarkerPoints(report).map((point) => (
                  <ViewMarker
                    key={`${report.id}-${point.lng},${point.lat}-${kind}`}
                    coordinate={{ latitude: point.lat, longitude: point.lng }}
                    size={TRAFFIC_MARKER_SIZE}
                    ground={TRAFFIC_GROUND}
                    dimmed={aside}
                    changes={selected}
                    zIndex={selected ? 12 : 9}
                    accessibilityLabel={report.categoryName}
                    stopPropagation
                    onPress={select}
                  >
                    <TrafficMarker kind={kind} selected={selected} />
                  </ViewMarker>
                ))
              : null}
          </Fragment>
        );
      })}
    </>
  );
}

function StretchLines({
  id,
  path,
  coordinates,
  color,
  striped,
  flood,
  stripeMetres,
  onPress,
}: {
  id: string;
  path: ReadonlyArray<{ lng: number; lat: number }>;
  coordinates: LatLng[];
  color: string;
  striped: boolean;
  flood: boolean;
  stripeMetres: number;
  onPress: () => void;
}) {
  const common = {
    coordinates,
    lineJoin: "round" as const,
    tappable: true,
    onPress,
  };
  if (striped) {
    const width = WIDTH + 3;
    const bars =
      Platform.OS === "android"
        ? null
        : new TrailPath(path).alternate(stripeMetres);
    return (
      <>
        <Polyline
          {...common}
          strokeColor={EDGE}
          strokeWidth={width + 3}
          lineCap="butt"
          zIndex={3}
        />
        <Polyline
          {...common}
          strokeColor={WHITE}
          strokeWidth={width}
          lineCap="butt"
          zIndex={4}
        />
        {bars ? (
          bars.map((bar, index) => (
            <Polyline
              // biome-ignore lint/suspicious/noArrayIndexKey: bars of one stretch, rebuilt together
              key={`${id}-bar-${index}`}
              coordinates={lineCoordinates(bar)}
              strokeColor={color}
              strokeWidth={width}
              lineCap="butt"
              lineJoin="round"
              tappable
              onPress={onPress}
              zIndex={5}
            />
          ))
        ) : (
          <Polyline
            {...common}
            strokeColor={color}
            strokeWidth={width}
            lineCap="butt"
            lineDashPattern={ANDROID_BARRIER_DASH}
            zIndex={5}
          />
        )}
      </>
    );
  }
  if (flood) {
    const wavelength = stripeMetres * 2.4;
    const wave = new TrailPath(path).wave(wavelength * 0.18, wavelength);
    return (
      <>
        <Polyline
          {...common}
          strokeColor={tint(color, 0.28)}
          strokeWidth={WIDTH + 12}
          lineCap="round"
          zIndex={3}
        />
        <Polyline
          {...common}
          strokeColor={WHITE}
          strokeWidth={WIDTH + 4}
          lineCap="round"
          zIndex={4}
        />
        <Polyline
          {...common}
          strokeColor={color}
          strokeWidth={WIDTH + 1}
          lineCap="round"
          zIndex={5}
        />
        <Polyline
          coordinates={lineCoordinates(wave)}
          strokeColor="rgba(255, 255, 255, 0.95)"
          strokeWidth={2}
          lineCap="round"
          lineJoin="round"
          zIndex={6}
        />
      </>
    );
  }
  return (
    <>
      <Polyline
        {...common}
        strokeColor={WHITE}
        strokeWidth={WIDTH + 4}
        lineCap="round"
        zIndex={3}
      />
      <Polyline
        {...common}
        strokeColor={color}
        strokeWidth={WIDTH}
        lineCap="round"
        zIndex={4}
      />
    </>
  );
}

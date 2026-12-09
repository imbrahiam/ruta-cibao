import { PROVINCE_BOUNDS } from "@ruta/shared/geo";
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { StyleSheet, useWindowDimensions } from "react-native";
import MapView, { Marker, Polyline, type Region } from "react-native-maps";
import { useReducedMotion } from "react-native-reanimated";
import { PIN_TONES, palettes, type Scheme, useThemeId } from "@/ui/theme";
import { basemapProps, usesGoogleMaps } from "./basemap";
import type { EcoRoute, PlaceFeature, TrafficReport } from "./data";
import { declutter, spaced } from "./declutter";
import { lineCoordinates, regionAt, zoomForRegion } from "./geometry";
import {
  PlacePin,
  pinAnchor,
  placePinSize,
  RouteStartPin,
  StopDisc,
} from "./markers";
import { TrafficLayer, trafficMarkerPoints } from "./traffic-layer";
import type { TrailStop } from "./trail-stops";

export type MapSelection =
  | { kind: "place"; id: string }
  | { kind: "route"; id: string }
  | { kind: "traffic"; id: string };

type Point = { lng: number; lat: number };

export type ProvinceMapHandle = {
  /** Brings a point to the middle of the uncovered map, at street level. */
  focus: (
    point: Point,
    options?: { bottom?: number; animated?: boolean },
  ) => void;
  /** Fits points into the uncovered map, with room for pins at the edges. */
  frame: (points: readonly Point[], options?: { bottom?: number }) => void;
  /** Glides to where the person is. */
  locate: (point: Point) => void;
};

export type ProvinceMapProps = {
  scheme: Scheme;
  /** Tilted, with buildings in relief. */
  threeD: boolean;
  showUserLocation: boolean;
  /** What covers the map's top (the header) and bottom (tab bar, sheet). */
  padding: { top: number; bottom: number };
  places: readonly PlaceFeature[];
  routes: readonly EcoRoute[];
  traffic: readonly TrafficReport[];
  selection: MapSelection | null;
  /** The selected route's line and stops, which replace every other pin. */
  route: EcoRoute | null;
  stops: readonly TrailStop[];
  onSelect: (selection: MapSelection | null) => void;
  /** The person moved the map by hand: the camera stops following them. */
  onPanDrag: () => void;
};

/** Sabaneta's centre: where the map opens unless it knows where you are. */
const TOWN = { lng: -71.3414, lat: 19.4772 } as const;
const TOWN_SPAN = 0.024;
const [WEST, SOUTH, EAST, NORTH] = PROVINCE_BOUNDS;
/** Choosing a place comes in to a few blocks around it, never pulling back out. */
const FOCUS_ZOOM = 16;
const RELIEF_PITCH = 55;
/** How long a marker keeps tracking its view after its look changes. */
const SETTLE_MS = 800;

/**
 * The province on one map: places, eco routes and what is happening on the
 * road. Muted basemap with no points of interest; the places are the ones the
 * province curates. Overlapping pins give way until the zoom separates them
 * (no clusters), and a selection dims everything else to 0.45.
 */
export const ProvinceMap = forwardRef<ProvinceMapHandle, ProvinceMapProps>(
  function ProvinceMap(
    {
      scheme,
      threeD,
      showUserLocation,
      padding,
      places,
      routes,
      traffic,
      selection,
      route,
      stops,
      onSelect,
      onPanDrag,
    },
    ref,
  ) {
    const map = useRef<MapView>(null);
    const reduced = useReducedMotion();
    const { width, height } = useWindowDimensions();
    const colors = palettes[scheme];
    const look = `${scheme}-${useThemeId()}`;
    const [region, setRegion] = useState<Region>(() => ({
      longitude: TOWN.lng,
      latitude: TOWN.lat,
      longitudeDelta: TOWN_SPAN,
      latitudeDelta: TOWN_SPAN,
    }));
    const zoomRef = useRef(15);
    zoomRef.current = zoomForRegion(region, width);
    const [bottomOverride, setBottomOverride] = useState<number | null>(null);
    const bottom = bottomOverride ?? padding.bottom;

    /**
     * A camera move asked for before the map is ready (a share link opening
     * the app cold) would be lost to the initial framing: hold the latest.
     */
    const ready = useRef(false);
    const pending = useRef<(() => void) | null>(null);
    const whenReady = useCallback((move: () => void) => {
      if (ready.current) move();
      else pending.current = move;
    }, []);

    /**
     * One camera move for both basemaps. Google animates a camera (centre,
     * zoom, pitch) inside the map padding; MapKit takes a region sized for
     * the uncovered part of the screen, then tilts.
     */
    const moveCamera = useCallback(
      (center: Point, zoom: number, duration: number, cover?: number) => {
        const pitch = threeD ? RELIEF_PITCH : 0;
        if (usesGoogleMaps()) {
          map.current?.animateCamera(
            {
              center: { latitude: center.lat, longitude: center.lng },
              zoom,
              pitch,
            },
            { duration },
          );
          return;
        }
        const inner = height - padding.top - (cover ?? bottom);
        map.current?.animateToRegion(
          regionAt([center.lng, center.lat], zoom, width, inner),
          duration,
        );
        if (threeD) {
          setTimeout(
            () => map.current?.animateCamera({ pitch }, { duration: 300 }),
            duration,
          );
        }
      },
      [threeD, width, height, padding.top, bottom],
    );

    const duration = (animated: boolean) => (animated && !reduced ? 600 : 0);

    useImperativeHandle(
      ref,
      () => ({
        focus: (point, { bottom: cover, animated = true } = {}) =>
          whenReady(() => {
            // The padding moves first, so the point lands above the sheet
            // height it is about to have, not the one it has now.
            setBottomOverride(cover ?? null);
            const zoom = Math.max(zoomRef.current, FOCUS_ZOOM);
            requestAnimationFrame(() =>
              moveCamera(point, zoom, duration(animated), cover),
            );
          }),
        frame: (points, { bottom: cover } = {}) =>
          whenReady(() => {
            if (points.length === 0) return;
            setBottomOverride(cover ?? null);
            let west = Infinity;
            let east = -Infinity;
            let south = Infinity;
            let north = -Infinity;
            for (const point of points) {
              west = Math.min(west, point.lng);
              east = Math.max(east, point.lng);
              south = Math.min(south, point.lat);
              north = Math.max(north, point.lat);
            }
            // Room at the edges for a pin standing on its point, never closer
            // than about a town block.
            const open = height - padding.top - (cover ?? padding.bottom);
            const usableHeight = Math.max(open - 2 * 56, 80);
            const usableWidth = Math.max(width - 2 * 72, 80);
            const middle = (south + north) / 2;
            const cos = Math.cos((middle * Math.PI) / 180);
            const lngSpan = Math.max(east - west, 0.004);
            const latSpan = Math.max(north - south, 0.004);
            const zoom = Math.min(
              Math.log2((360 * usableWidth) / (256 * lngSpan)),
              Math.log2((360 * usableHeight * cos) / (256 * latSpan)),
              17,
            );
            requestAnimationFrame(() =>
              moveCamera(
                { lng: (west + east) / 2, lat: middle },
                zoom,
                duration(true),
                cover,
              ),
            );
          }),
        locate: (point) =>
          whenReady(() =>
            moveCamera(point, Math.max(zoomRef.current, 15), duration(true)),
          ),
      }),
      [whenReady, moveCamera, height, width, padding, reduced],
    );

    // Flat or in relief: the camera tilts in place.
    const firstPitch = useRef(true);
    useEffect(() => {
      if (firstPitch.current) {
        firstPitch.current = false;
        return;
      }
      map.current?.animateCamera(
        { pitch: threeD ? RELIEF_PITCH : 0 },
        { duration: reduced ? 0 : 500 },
      );
    }, [threeD, reduced]);

    // Leaving the selection hands the padding back to the screen.
    useEffect(() => {
      if (!selection) setBottomOverride(null);
    }, [selection]);

    const selectedPlace = selection?.kind === "place" ? selection.id : null;
    const dimmed = selection !== null;

    const markerPoints = useMemo(
      () => traffic.flatMap(trafficMarkerPoints),
      [traffic],
    );

    // At most one place per cell of about 46 points, then a pin's footprint
    // kept clear around each pin and around the road notices.
    const thinned = useMemo(() => {
      const perPoint = region.latitudeDelta / Math.max(height, 1);
      const cell = perPoint * 46;
      const candidates = places.map((feature) => {
        const [lng = 0, lat = 0] = feature.geometry.coordinates;
        return {
          id: feature.properties.id,
          lng,
          lat,
          hasPicture: Boolean(
            feature.properties.thumbnailUrl ?? feature.properties.thumb,
          ),
          feature,
        };
      });
      const gridded = declutter(candidates, cell, cell, selectedPlace);
      return spaced(gridded, markerPoints, perPoint, selectedPlace);
    }, [places, region.latitudeDelta, height, selectedPlace, markerPoints]);

    // A snapshot taken before an SVG glyph has drawn loses it: markers track
    // their views for a moment after the set or the look changes.
    const shownKey = thinned.map((place) => place.id).join(",");
    const [settling, setSettling] = useState(true);
    // biome-ignore lint/correctness/useExhaustiveDependencies: these are the triggers, not values read inside.
    useEffect(() => {
      setSettling(true);
      const timer = setTimeout(() => setSettling(false), SETTLE_MS);
      return () => clearTimeout(timer);
    }, [shownKey, selection, look, route?.id]);

    const stripeMetres = Math.max(
      ((region.latitudeDelta * 111_000) / Math.max(height, 1)) * 10,
      3,
    );

    return (
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        {...basemapProps(scheme)}
        initialRegion={region}
        mapPadding={{ top: padding.top, bottom, left: 0, right: 0 }}
        minZoomLevel={7}
        maxZoomLevel={19}
        showsUserLocation={showUserLocation}
        showsMyLocationButton={false}
        showsCompass
        showsBuildings={threeD}
        showsIndoors={false}
        showsTraffic={false}
        toolbarEnabled={false}
        pitchEnabled={threeD}
        rotateEnabled
        moveOnMarkerPress={false}
        loadingEnabled
        loadingBackgroundColor={colors.background}
        loadingIndicatorColor={colors.textTertiary}
        onMapReady={() => {
          ready.current = true;
          map.current?.setMapBoundaries(
            { latitude: NORTH + 0.5, longitude: EAST + 0.6 },
            { latitude: SOUTH - 0.5, longitude: WEST - 0.6 },
          );
          if (threeD) {
            map.current?.animateCamera(
              { pitch: RELIEF_PITCH },
              { duration: 0 },
            );
          }
          pending.current?.();
          pending.current = null;
        }}
        onRegionChangeComplete={setRegion}
        onPanDrag={onPanDrag}
        onPress={(event) => {
          if (event.nativeEvent.action === "marker-press") return;
          // A road notice stays open until dismissed or replaced; a tap on
          // the empty map lets go of a place or a route.
          if (selection?.kind !== "traffic") onSelect(null);
        }}
      >
        <TrafficLayer
          reports={traffic}
          selectedId={selection?.kind === "traffic" ? selection.id : null}
          dimmed={dimmed}
          showMarkers={!route}
          stripeMetres={stripeMetres}
          settling={settling}
          onSelect={(id) => onSelect({ kind: "traffic", id })}
        />

        {route ? (
          <>
            <Polyline
              coordinates={lineCoordinates(route.path)}
              strokeColor={PIN_TONES.trail}
              strokeWidth={6}
              lineCap="round"
              lineJoin="round"
              zIndex={6}
            />
            {stops.map((stop, index) => (
              <Marker
                key={`${stop.id}-${look}`}
                coordinate={{ latitude: stop.lat, longitude: stop.lng }}
                anchor={{ x: 0.5, y: 0.5 }}
                tracksViewChanges={settling}
                zIndex={14}
                accessibilityLabel={stop.name ?? undefined}
                tappable={Boolean(stop.placeId && stop.kind === "place")}
                onPress={() => {
                  if (stop.placeId && stop.kind === "place") {
                    onSelect({ kind: "place", id: stop.placeId });
                  }
                }}
              >
                <StopDisc index={index} stop={stop} />
              </Marker>
            ))}
          </>
        ) : (
          <>
            {routes.map((item) => {
              const start = item.path[0];
              if (!start) return null;
              return (
                <Marker
                  key={`route-${item.id}-${look}`}
                  coordinate={{ latitude: start.lat, longitude: start.lng }}
                  anchor={pinAnchor(placePinSize(false))}
                  tracksViewChanges={settling}
                  opacity={dimmed ? 0.45 : 1}
                  zIndex={7}
                  accessibilityLabel={item.name}
                  onPress={() => onSelect({ kind: "route", id: item.id })}
                >
                  <RouteStartPin />
                </Marker>
              );
            })}
            {thinned.map(({ feature, lng, lat, id }) => {
              const selected = id === selectedPlace;
              return (
                <Marker
                  key={`place-${id}-${selected ? "s" : "n"}-${look}`}
                  coordinate={{ latitude: lat, longitude: lng }}
                  anchor={pinAnchor(placePinSize(selected))}
                  tracksViewChanges={settling}
                  opacity={dimmed && !selected ? 0.45 : 1}
                  zIndex={selected ? 15 : 8}
                  accessibilityLabel={feature.properties.name}
                  onPress={() => onSelect({ kind: "place", id })}
                >
                  <PlacePin
                    icon={feature.properties.icon}
                    color={feature.properties.color}
                    selected={selected}
                  />
                </Marker>
              );
            })}
          </>
        )}
      </MapView>
    );
  },
);

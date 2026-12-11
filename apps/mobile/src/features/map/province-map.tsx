import { PROVINCE_BOUNDS } from "@ruta/shared/geo";
import { Image } from "expo-image";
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
import MapView, { type Region } from "react-native-maps";
import { useReducedMotion } from "react-native-reanimated";
import { photoUri } from "@/ui/cover-photo";
import { palettes, type Scheme, useThemeId } from "@/ui/theme";
import { basemapProps, usesGoogleMaps } from "./basemap";
import { clusterIndex, clustersIn } from "./clusters";
import {
  type EcoRoute,
  type PlaceFeature,
  SABANETA,
  type TrafficReport,
  type Viewport,
} from "./data";
import { spaced } from "./declutter";
import { regionAt, regionBounds, zoomForRegion } from "./geometry";
import {
  ClusterMarker,
  hasPhoto,
  PlaceMarker,
  RouteMapOverlay,
  RouteStartMarker,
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
    options?: { bottom?: number; animated?: boolean; zoom?: number },
  ) => void;
  /** Fits points into the uncovered map, with room for pins at the edges. */
  frame: (points: readonly Point[], options?: { bottom?: number }) => void;
  /** Glides to where the person is. */
  locate: (point: Point) => void;
};

type ProvinceMapProps = {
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
  onViewport: (bounds: Viewport) => void;
};

const TOWN_SPAN = 0.024;
const [WEST, SOUTH, EAST, NORTH] = PROVINCE_BOUNDS;
/** Choosing a place comes in to a few blocks around it, never pulling back out. */
const FOCUS_ZOOM = 16;
const RELIEF_PITCH = 55;

/**
 * The province on one map: places, eco routes and what is happening on the
 * road. Muted basemap with no points of interest; the places are the ones the
 * province curates, each shown by its photo. Close places gather into a
 * stack of their photos until the zoom separates them, and a selection dims
 * everything else to 0.45.
 */
/** A place as clustering and its marker need it. */
function clusterPlace(feature: PlaceFeature) {
  const [lng = 0, lat = 0] = feature.geometry.coordinates;
  const item = feature.properties;
  const photo = item.thumbnailUrl ?? item.thumb ?? null;
  return {
    id: item.id,
    lng,
    lat,
    hasPicture: hasPhoto(photo),
    marker: {
      id: item.id,
      name: item.name,
      lng,
      lat,
      photo,
      icon: item.icon,
      color: item.color,
    },
  };
}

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
      onViewport,
    },
    ref,
  ) {
    const map = useRef<MapView>(null);
    const reduced = useReducedMotion();
    const { width, height } = useWindowDimensions();
    const colors = palettes[scheme];
    const look = `${scheme}-${useThemeId()}`;
    const [region, setRegion] = useState<Region>(() => ({
      longitude: SABANETA.lng,
      latitude: SABANETA.lat,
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
     * zoom, pitch) inside the map padding; MapKit uses altitude and a lifted centre.
     */
    const moveCamera = useCallback(
      (center: Point, zoom: number, duration: number, cover?: number) => {
        const pitch = threeD ? RELIEF_PITCH : 0;
        if (usesGoogleMaps()) {
          const camera = {
            center: { latitude: center.lat, longitude: center.lng },
            zoom,
            pitch,
          };
          if (duration) map.current?.animateCamera(camera, { duration });
          else map.current?.setCamera(camera);
          return;
        }
        const { latitudeDelta, longitudeDelta } = regionAt(
          [center.lng, center.lat],
          zoom,
          width,
          height,
        );
        const lift = ((cover ?? bottom) - padding.top) / 2;
        const camera = {
          center: {
            latitude: center.lat - (lift * latitudeDelta) / height,
            longitude: center.lng,
          },
          altitude: longitudeDelta * 111_000 * (threeD ? 1.9 : 1),
          pitch,
        };
        if (duration) map.current?.animateCamera(camera, { duration });
        else map.current?.setCamera(camera);
      },
      [threeD, width, height, padding.top, bottom],
    );

    const duration = reduced ? 0 : 600;

    /**
     * Fits points into the uncovered map. `minZoom` comes in at least that
     * far, so a stack's members always come apart when it is tapped.
     */
    const frame = useCallback(
      (
        points: readonly Point[],
        {
          bottom: cover,
          minZoom = 0,
        }: { bottom?: number; minZoom?: number } = {},
      ) =>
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
          const zoom = Math.max(
            Math.min(
              Math.log2((360 * usableWidth) / (256 * lngSpan)),
              Math.log2((360 * usableHeight * cos) / (256 * latSpan)),
              17,
            ),
            minZoom,
          );
          requestAnimationFrame(() =>
            moveCamera(
              { lng: (west + east) / 2, lat: middle },
              zoom,
              duration,
              cover,
            ),
          );
        }),
      [whenReady, moveCamera, height, width, padding, duration],
    );

    useImperativeHandle(
      ref,
      () => ({
        focus: (
          point,
          {
            bottom: cover,
            animated = true,
            zoom = Math.max(zoomRef.current, FOCUS_ZOOM),
          } = {},
        ) =>
          whenReady(() => {
            // The padding moves first, so the point lands above the sheet
            // height it is about to have, not the one it has now.
            setBottomOverride(cover ?? null);
            requestAnimationFrame(() =>
              moveCamera(point, zoom, animated ? duration : 0, cover),
            );
          }),
        frame,
        locate: (point) =>
          whenReady(() =>
            moveCamera(point, Math.max(zoomRef.current, 15), duration),
          ),
      }),
      [whenReady, moveCamera, frame, duration],
    );

    // Flat or in relief: the camera tilts in place.
    const firstPitch = useRef(true);
    useEffect(() => {
      if (firstPitch.current) {
        firstPitch.current = false;
        return;
      }
      const camera = { pitch: threeD ? RELIEF_PITCH : 0 };
      if (reduced) map.current?.setCamera(camera);
      else map.current?.animateCamera(camera, { duration: 500 });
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

    const placeIndex = useMemo(
      () => clusterIndex(places.map(clusterPlace)),
      [places],
    );

    // Places and stacks around the view (half a screen of margin, so panning
    // does not pop them in), then each single place kept clear of the road
    // notices, which always win. The selected place is always drawn.
    const visible = useMemo(() => {
      const [west, south, east, north] = regionBounds(region);
      const x = (east - west) / 2;
      const y = (north - south) / 2;
      const items = clustersIn(
        placeIndex,
        [west - x, south - y, east + x, north + y],
        zoomForRegion(region, width),
        selectedPlace,
      );
      const perPoint = region.latitudeDelta / Math.max(height, 1);
      const singles = spaced(
        items.flatMap((item) => (item.kind === "place" ? [item.place] : [])),
        markerPoints,
        perPoint,
        selectedPlace,
      );
      const stacks = items.flatMap((item) =>
        item.kind === "cluster" ? [item] : [],
      );
      const selected =
        selectedPlace && !singles.some((place) => place.id === selectedPlace)
          ? places.find((feature) => feature.properties.id === selectedPlace)
          : undefined;
      if (selected) singles.push(clusterPlace(selected));
      return { singles, stacks };
    }, [
      placeIndex,
      places,
      region,
      width,
      height,
      selectedPlace,
      markerPoints,
    ]);

    // Warm the cache with the photos in and around the view, so markers that
    // pan in find their picture at once and are snapshotted a single time.
    const prefetched = useRef(new Set<string>());
    useEffect(() => {
      const urls = [
        ...visible.singles.map((place) => place.marker.photo),
        ...visible.stacks.flatMap((stack) =>
          stack.stack.map((place) => place.marker.photo),
        ),
      ]
        .filter(hasPhoto)
        .map(photoUri)
        .filter((url): url is string => {
          if (!url || prefetched.current.has(url)) return false;
          prefetched.current.add(url);
          return true;
        });
      if (urls.length) void Image.prefetch(urls, "memory-disk");
    }, [visible]);

    const reportViewport = (current: Region) => {
      const [west, south, east, north] = regionBounds(current);
      onViewport({ west, south, east, north });
    };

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
        zoomControlEnabled={false}
        maxZoomLevel={19}
        showsUserLocation={showUserLocation}
        showsMyLocationButton={false}
        showsCompass={!usesGoogleMaps()}
        showsBuildings={threeD}
        showsIndoors={false}
        showsTraffic={false}
        toolbarEnabled={false}
        pitchEnabled={threeD}
        rotateEnabled
        moveOnMarkerPress={false}
        loadingEnabled
        loadingBackgroundColor={colors.page}
        loadingIndicatorColor={colors.textTertiary}
        onMapReady={() => {
          ready.current = true;
          reportViewport(region);
          if (usesGoogleMaps())
            map.current?.setMapBoundaries(
              { latitude: NORTH + 0.5, longitude: EAST + 0.6 },
              { latitude: SOUTH - 0.5, longitude: WEST - 0.6 },
            );
          if (threeD) map.current?.setCamera({ pitch: RELIEF_PITCH });
          pending.current?.();
          pending.current = null;
        }}
        onRegionChangeComplete={(current) => {
          setRegion(current);
          reportViewport(current);
        }}
        onRegionChangeStart={(_current, details) => {
          if (details?.isGesture) onPanDrag();
        }}
        onPanDrag={onPanDrag}
        onTouchMove={usesGoogleMaps() ? undefined : onPanDrag}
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
          onSelect={(id) => onSelect({ kind: "traffic", id })}
        />

        {route ? (
          <RouteMapOverlay
            path={route.path}
            stops={stops}
            provinceLook={look}
            onPlace={(id) => onSelect({ kind: "place", id })}
          />
        ) : (
          <>
            {routes.map((item) => {
              const start = item.path[0];
              if (!start) return null;
              return (
                <RouteStartMarker
                  key={`route-${item.id}-${look}`}
                  name={item.name}
                  lng={start.lng}
                  lat={start.lat}
                  photo={item.imageUrl}
                  dimmed={dimmed}
                  onPress={() => onSelect({ kind: "route", id: item.id })}
                />
              );
            })}
            {visible.stacks.map((stack) => (
              <ClusterMarker
                key={`stack-${stack.stack.map((place) => place.id).join("-")}-${stack.count}-${look}`}
                lng={stack.lng}
                lat={stack.lat}
                count={stack.count}
                stack={stack.stack.map((place) => place.marker)}
                dimmed={dimmed}
                onPress={() =>
                  frame(stack.members, { minZoom: stack.expansionZoom })
                }
              />
            ))}
            {visible.singles.map(({ marker }) => {
              const selected = marker.id === selectedPlace;
              return (
                <PlaceMarker
                  key={`place-${marker.id}-${selected ? "s" : "n"}-${look}-${marker.icon}-${marker.color}-${marker.photo ?? ""}`}
                  place={marker}
                  selected={selected}
                  dimmed={dimmed}
                  onPress={() => onSelect({ kind: "place", id: marker.id })}
                />
              );
            })}
          </>
        )}
      </MapView>
    );
  },
);

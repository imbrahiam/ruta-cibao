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
import {
  Platform,
  PlatformColor,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import MapView, {
  type Camera,
  type LatLng,
  type Region,
} from "react-native-maps";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { photoUri } from "@/ui/cover-photo";
import { releaseLaunchVeil } from "@/ui/launch-veil";
import { haptic } from "@/ui/pressable";
import { ease, palettes, type Scheme, useThemeId } from "@/ui/theme";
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
import {
  type Band,
  bandPadding,
  boxForZoom,
  cameraCenter,
  FOCUS_MAX_ZOOM,
  insideBand,
  type MapPoint,
  type MapSize,
  nearest,
  regionBounds,
  revealBand,
  revealMove,
  revealTarget,
  zoomForRegion,
} from "./geometry";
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

type Point = MapPoint;

export type ProvinceMapHandle = {
  /**
   * Brings points into the part of the map nobody covers: between the search
   * row and `cover` (the sheet's height, or the tab bar). One place lands at
   * street level, several are fitted; the camera moves only when needed.
   */
  reveal: (
    points: readonly Point[],
    options: {
      cover: number;
      zoom?: number;
      minZoom?: number;
      maxZoom?: number;
    },
  ) => void;
  /** Keeps the camera as it is now, to come back to when a selection closes. */
  rememberCamera: () => void;
  /** Goes back to the remembered camera, unless the person moved the map since. */
  returnToRememberedCamera: () => void;
  /** Glides to where the person is. */
  locate: (point: Point, options?: { zoom?: number }) => void;
};

type ProvinceMapProps = {
  scheme: Scheme;
  showUserLocation: boolean;
  /**
   * What always covers the map: the search row's bottom and the tab bar.
   * Constant; it places the legal label and compass and bounds every reveal.
   */
  chrome: { top: number; bottom: number };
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
/** Finding yourself never shows less than a few streets around you. */
const LOCATE_ZOOM = 15;
/** Google animates for this long; MapKit uses its own glide. */
const GOOGLE_CAMERA_MS = 450;
/** A far reveal cuts under the page colour: in, cut, out. */
const VEIL_IN_MS = 160;
const VEIL_OUT_MS = 220;
/** Longest wait for the first photos, or for a move to report it settled. */
const HOLD_MS = 600;
/** Closing on an empty map brings back this many of the nearest places. */
const NEAREST = 6;
/** Tolerance of the development check that a revealed place is in the band. */
const DEV_SLACK = 2;
/**
 * Whether MapKit adds `mapPadding` (its layout margins) to `edgePadding`.
 * react-native-maps fits with `setVisibleMapRect:edgePadding:` on the whole
 * view, so it does not; flip this if the development warning says otherwise.
 */
const MAPKIT_ADDS_MAP_PADDING = false;
/** The standard blue "you are here" dot on MapKit (Google draws its own). */
const USER_DOT =
  Platform.OS === "ios"
    ? // The native prop is a colour; the TypeScript type only says string.
      (PlatformColor("systemBlue") as unknown as string)
    : undefined;

const latLng = ({ lng, lat }: Point): LatLng => ({
  latitude: lat,
  longitude: lng,
});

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

/**
 * The province on one map: places, eco routes and what is happening on the
 * road. Muted basemap with no points of interest; the places are the ones the
 * province curates, each shown by its photo. Close places gather into a
 * stack of their photos until the zoom separates them, and a selection dims
 * everything else to 0.6. A tap on the empty map lets go of any selection.
 */
export const ProvinceMap = forwardRef<ProvinceMapHandle, ProvinceMapProps>(
  function ProvinceMap(
    {
      scheme,
      showUserLocation,
      chrome,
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
    const regionRef = useRef(region);
    /** The map view's own size, from its layout (never the window). */
    const size = useRef<MapSize | null>(null);
    const placesRef = useRef(places);
    placesRef.current = places;

    /**
     * A camera move asked for before the map is ready and laid out (a share
     * link opening the app cold) would be lost to the initial framing: hold
     * the latest.
     */
    const ready = useRef(false);
    const [mapReady, setMapReady] = useState(false);
    const pending = useRef<(() => void) | null>(null);
    const whenReady = useCallback((move: () => void) => {
      if (ready.current && size.current) move();
      else pending.current = move;
    }, []);
    const flush = useCallback(() => {
      if (!ready.current || !size.current) return;
      const move = pending.current;
      pending.current = null;
      move?.();
    }, []);

    /** Moves newer than an unfinished reveal win over it. */
    const moveId = useRef(0);
    /** The person moved the map by hand since the camera was remembered. */
    const panned = useRef(false);
    const remembered = useRef<Camera | null>(null);
    /** After the next settled move: lift the veil, check something is in view, check the band. */
    const after = useRef<{
      veil: boolean;
      empty: boolean;
      check: { point: Point; band: Band } | null;
    }>({ veil: false, empty: false, check: null });
    const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
    const later = useCallback((run: () => void, ms: number) => {
      timers.current.push(setTimeout(run, ms));
    }, []);
    useEffect(
      () => () => {
        for (const timer of timers.current) clearTimeout(timer);
      },
      [],
    );

    const veil = useSharedValue(0);
    const veilStyle = useAnimatedStyle(() => ({ opacity: veil.get() }));
    const liftVeil = useCallback(() => {
      if (!after.current.veil) return;
      after.current.veil = false;
      veil.set(withTiming(0, { duration: VEIL_OUT_MS, easing: ease.out }));
    }, [veil]);

    const currentZoom = useCallback(
      () => zoomForRegion(regionRef.current, size.current?.width ?? width),
      [width],
    );

    /**
     * One camera move for both basemaps: `focus` in the middle of `band` at
     * `zoom`. MapKit fits a box sized for that zoom into the band; Google
     * takes a camera whose target sits in the middle of its padded view.
     */
    const moveTo = useCallback(
      (focus: Point, zoom: number, band: Band, animated: boolean) => {
        const view = size.current;
        if (!view) return;
        if (usesGoogleMaps()) {
          const center = cameraCenter(focus, zoom, band, view, {
            top: chrome.top,
            right: 0,
            bottom: chrome.bottom,
            left: 0,
          });
          const camera = { center: latLng(center), zoom, heading: 0, pitch: 0 };
          if (animated)
            map.current?.animateCamera(camera, { duration: GOOGLE_CAMERA_MS });
          else map.current?.setCamera(camera);
          return;
        }
        const padding = bandPadding(band, view);
        if (MAPKIT_ADDS_MAP_PADDING) {
          padding.top -= chrome.top;
          padding.bottom -= chrome.bottom;
        }
        map.current?.fitToCoordinates(
          boxForZoom(focus, zoom, band).map(latLng),
          {
            edgePadding: padding,
            animated,
          },
        );
      },
      [chrome.top, chrome.bottom],
    );

    /** Far moves cut under the page colour so no blank tiles fly past. */
    const cut = useCallback(
      (move: () => void) => {
        if (reduced) {
          move();
          return;
        }
        veil.set(withTiming(1, { duration: VEIL_IN_MS, easing: ease.out }));
        const id = moveId.current;
        later(() => {
          if (id !== moveId.current) {
            veil.set(withTiming(0, { duration: VEIL_OUT_MS }));
            return;
          }
          after.current.veil = true;
          move();
          later(liftVeil, HOLD_MS);
        }, VEIL_IN_MS);
      },
      [reduced, veil, later, liftVeil],
    );

    const reveal = useCallback<ProvinceMapHandle["reveal"]>(
      (points, { cover, ...options }) =>
        whenReady(() => {
          const view = size.current;
          if (!view) return;
          const band = revealBand(view, chrome.top, cover);
          const target = revealTarget(points, band, options);
          if (!target) return;
          moveId.current += 1;
          const id = moveId.current;
          const asked = map.current?.pointForCoordinate(latLng(target.focus));
          void (asked ?? Promise.reject())
            .catch(() => null)
            .then((onScreen) => {
              if (id !== moveId.current) return;
              const move = revealMove(
                target,
                onScreen,
                currentZoom(),
                band,
                view,
              );
              if (move.kind === "none") return;
              if (__DEV__ && target.single)
                after.current.check = { point: target.focus, band };
              const go = (animated: boolean) =>
                moveTo(target.focus, move.zoom, band, animated);
              if (move.kind === "cut") cut(() => go(false));
              else go(!reduced);
            });
        }),
      [whenReady, chrome.top, currentZoom, moveTo, cut, reduced],
    );

    /** Never leave the person on an empty map: bring back the nearest places. */
    const fillIfEmpty = useCallback(() => {
      after.current.empty = false;
      const [west, south, east, north] = regionBounds(regionRef.current);
      const points = placesRef.current.map((feature) => {
        const [lng = 0, lat = 0] = feature.geometry.coordinates;
        return { lng, lat };
      });
      const inView = points.some(
        ({ lng, lat }) =>
          lng >= west && lng <= east && lat >= south && lat <= north,
      );
      if (inView || points.length === 0) return;
      const { latitude, longitude } = regionRef.current;
      reveal(nearest(points, { lng: longitude, lat: latitude }, NEAREST), {
        cover: chrome.bottom,
      });
    }, [reveal, chrome.bottom]);

    useImperativeHandle(
      ref,
      () => ({
        reveal,
        rememberCamera: () => {
          panned.current = false;
          remembered.current = null;
          void map.current
            ?.getCamera()
            .then((camera) => {
              remembered.current = camera;
            })
            .catch(() => undefined);
        },
        returnToRememberedCamera: () => {
          moveId.current += 1;
          const camera = remembered.current;
          remembered.current = null;
          if (!camera || panned.current || !ready.current) {
            fillIfEmpty();
            return;
          }
          after.current.empty = true;
          if (reduced) map.current?.setCamera(camera);
          else
            map.current?.animateCamera(camera, { duration: GOOGLE_CAMERA_MS });
          later(() => {
            if (after.current.empty) fillIfEmpty();
          }, HOLD_MS);
        },
        locate: (point, { zoom } = {}) => {
          // Asked for before the map could show it (the first fix at
          // launch): it opens there, with no flight over blank tiles.
          const live = ready.current && size.current !== null;
          whenReady(() => {
            const view = size.current;
            if (!view) return;
            moveId.current += 1;
            moveTo(
              point,
              zoom ?? Math.max(currentZoom(), LOCATE_ZOOM),
              revealBand(view, chrome.top, chrome.bottom),
              live && !reduced,
            );
          });
        },
      }),
      [
        reveal,
        fillIfEmpty,
        reduced,
        later,
        whenReady,
        moveTo,
        currentZoom,
        chrome.top,
        chrome.bottom,
      ],
    );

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
    // The launch veil holds for the first set (at most 600 ms after ready).
    const prefetched = useRef(new Set<string>());
    const warming = useRef<Promise<unknown>>(Promise.resolve());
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
      if (urls.length)
        warming.current = Promise.all([
          warming.current,
          Image.prefetch(urls, "memory-disk").catch(() => false),
        ]);
      if (mapReady && visible.singles.length + visible.stacks.length > 0)
        void warming.current.finally(() => releaseLaunchVeil("map"));
    }, [visible, mapReady]);

    useEffect(() => {
      if (!mapReady) return;
      const timer = setTimeout(() => releaseLaunchVeil("map"), HOLD_MS);
      return () => clearTimeout(timer);
    }, [mapReady]);

    const reportViewport = (current: Region) => {
      const [west, south, east, north] = regionBounds(current);
      onViewport({ west, south, east, north });
    };

    const handPan = () => {
      panned.current = true;
      onPanDrag();
    };

    // MapKit reports a tap on a road stretch to the stretch and then to the
    // map: the map's tap must not close what the stretch just opened.
    const overlayPress = useRef(false);
    const selectTraffic = (id: string) => {
      overlayPress.current = true;
      requestAnimationFrame(() => {
        overlayPress.current = false;
      });
      onSelect({ kind: "traffic", id });
    };

    const stripeMetres = Math.max(
      ((region.latitudeDelta * 111_000) / Math.max(height, 1)) * 10,
      3,
    );

    return (
      <View style={StyleSheet.absoluteFill}>
        <MapView
          ref={map}
          style={StyleSheet.absoluteFill}
          {...basemapProps(scheme)}
          initialRegion={region}
          mapPadding={{
            top: chrome.top,
            bottom: chrome.bottom,
            left: 0,
            right: 0,
          }}
          minZoomLevel={7}
          zoomControlEnabled={false}
          maxZoomLevel={19}
          showsUserLocation={showUserLocation}
          tintColor={USER_DOT}
          showsMyLocationButton={false}
          showsCompass={!usesGoogleMaps()}
          showsBuildings={false}
          showsIndoors={false}
          showsTraffic={false}
          toolbarEnabled={false}
          pitchEnabled={false}
          rotateEnabled
          moveOnMarkerPress={false}
          onLayout={(event) => {
            const { width: w, height: h } = event.nativeEvent.layout;
            size.current = { width: w, height: h };
            flush();
          }}
          onMapReady={() => {
            ready.current = true;
            setMapReady(true);
            reportViewport(region);
            if (usesGoogleMaps())
              map.current?.setMapBoundaries(
                { latitude: NORTH + 0.5, longitude: EAST + 0.6 },
                { latitude: SOUTH - 0.5, longitude: WEST - 0.6 },
              );
            flush();
          }}
          onRegionChangeComplete={(current) => {
            regionRef.current = current;
            setRegion(current);
            reportViewport(current);
            liftVeil();
            if (after.current.empty) fillIfEmpty();
            const check = after.current.check;
            after.current.check = null;
            if (__DEV__ && check)
              void map.current
                ?.pointForCoordinate(latLng(check.point))
                .then((point) => {
                  const band = {
                    top: check.band.top - DEV_SLACK,
                    right: check.band.right + DEV_SLACK,
                    bottom: check.band.bottom + DEV_SLACK,
                    left: check.band.left - DEV_SLACK,
                  };
                  if (!insideBand(point, band))
                    console.warn(
                      "ProvinceMap: the revealed place landed outside the band",
                      { point, band: check.band },
                    );
                })
                .catch(() => undefined);
          }}
          onRegionChangeStart={(_current, details) => {
            if (details?.isGesture) handPan();
          }}
          onPanDrag={handPan}
          onTouchMove={usesGoogleMaps() ? undefined : handPan}
          onPress={(event) => {
            if (event.nativeEvent.action === "marker-press") return;
            if (overlayPress.current) return;
            // One rule: a tap on the empty map lets go of whatever is open.
            if (selection) onSelect(null);
          }}
        >
          <TrafficLayer
            reports={traffic}
            selectedId={selection?.kind === "traffic" ? selection.id : null}
            dimmed={dimmed}
            showMarkers={!route}
            stripeMetres={stripeMetres}
            onSelect={selectTraffic}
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
                  onPress={() => {
                    void haptic("light");
                    reveal(stack.members, {
                      cover: chrome.bottom,
                      minZoom: stack.expansionZoom,
                      maxZoom: FOCUS_MAX_ZOOM,
                    });
                  }}
                />
              ))}
              {visible.singles.map(({ marker }) => (
                <PlaceMarker
                  key={`place-${marker.id}-${look}-${marker.icon}-${marker.color}-${marker.photo ?? ""}`}
                  place={marker}
                  selected={marker.id === selectedPlace}
                  dimmed={dimmed}
                  onPress={() => onSelect({ kind: "place", id: marker.id })}
                />
              ))}
            </>
          )}
        </MapView>
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: colors.page },
            veilStyle,
          ]}
        />
      </View>
    );
  },
);

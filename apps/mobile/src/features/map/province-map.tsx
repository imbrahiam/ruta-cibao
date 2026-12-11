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
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { photoUri } from "@/ui/cover-photo";
import { releaseLaunchVeil } from "@/ui/launch-veil";
import { haptic } from "@/ui/pressable";
import { ease, palettes, type Scheme, useThemeId } from "@/ui/theme";
import { basemapProps, usesGoogleMaps } from "./basemap";
import { clusterIndex, clustersIn, splitZoom } from "./clusters";
import {
  type EcoRoute,
  type PlaceFeature,
  SABANETA,
  type TrafficReport,
  type Viewport,
} from "./data";
import { spaced } from "./declutter";
import {
  altitudeFor,
  anchoredCenter,
  bandCenter,
  FOCUS_MAX_ZOOM,
  type MapPoint,
  type MapSize,
  measuredZoom,
  nearest,
  offTarget,
  regionBounds,
  revealBand,
  revealMove,
  revealPoint,
  revealTarget,
  type ScreenPoint,
  zoomForRegion,
} from "./geometry";
import {
  ClusterMarker,
  COMPACT_ZOOM,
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

/** How a reveal moved the camera: not at all, a glide, or a cut under the veil. */
export type RevealMotion = "none" | "glide" | "cut";

export type ProvinceMapHandle = {
  /**
   * Brings points into the part of the map nobody covers: between the search
   * row (or `top`) and `cover` (the sheet's height, or the tab bar). One place
   * lands at street level, several are fitted; the camera moves only when
   * needed. Resolves when the move starts (a cut: as the veil lifts).
   */
  reveal: (
    points: readonly Point[],
    options: {
      cover: number;
      top?: number;
      zoom?: number;
      minZoom?: number;
      maxZoom?: number;
    },
  ) => Promise<RevealMotion>;
  /** Keeps the camera as it is now, to come back to when a selection closes. */
  rememberCamera: () => void;
  /**
   * Goes back to the remembered camera, unless the person moved the map
   * since. After a cut nothing is remembered: the zoom stays and the last
   * focus settles into the middle of the free map.
   */
  returnToRememberedCamera: () => void;
  /** Glides to where the person is, close enough that no stack hides the dot. */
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
/** MapKit has no "tiles drawn" event: the veil lifts this long after a cut settles. */
const LIFT_AFTER_MS = 200;
/**
 * A move reported finished sooner than this after an animated move started
 * is the one it interrupted: the settle check waits for the next.
 */
const INTERRUPTED_MS = 150;
/** Google animates for this long; MapKit uses its own glide. */
const GOOGLE_CAMERA_MS = 450;
/** A far reveal cuts under the page colour: in, cut, out. */
const VEIL_IN_MS = 160;
const VEIL_OUT_MS = 220;
/** Longest wait for the first photos, or for a move to report it settled. */
const HOLD_MS = 600;
/** Closing on an empty map brings back this many of the nearest places. */
const NEAREST = 6;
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
const mapPoint = ({ latitude, longitude }: LatLng): Point => ({
  lng: longitude,
  lat: latitude,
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
    const placeIndex = useMemo(
      () => clusterIndex(places.map(clusterPlace)),
      [places],
    );
    const placeIndexRef = useRef(placeIndex);
    placeIndexRef.current = placeIndex;

    /**
     * A camera move asked for before the map is ready and laid out (a share
     * link opening the app cold) would be lost to the initial framing: hold
     * the latest, and let go of the one it replaces.
     */
    const ready = useRef(false);
    const [mapReady, setMapReady] = useState(false);
    const pending = useRef<{ move: () => void; drop: () => void } | null>(null);
    const whenReady = useCallback(
      (move: () => void, drop: () => void = () => undefined) => {
        if (ready.current && size.current) {
          move();
          return;
        }
        pending.current?.drop();
        pending.current = { move, drop };
      },
      [],
    );
    const flush = useCallback(() => {
      if (!ready.current || !size.current) return;
      const next = pending.current;
      pending.current = null;
      next?.move();
    }, []);

    /** Moves newer than an unfinished reveal win over it. */
    const moveId = useRef(0);
    /** The person moved the map by hand since the camera was remembered. */
    const panned = useRef(false);
    const remembered = useRef<Camera | null>(null);
    /** Bumped to drop a remembered camera that is still being read. */
    const rememberId = useRef(0);
    /** A cut happened since the camera was remembered: closing stays here. */
    const cutSince = useRef(false);
    /** Where the last reveal put its focus, to settle it when the sheet closes. */
    const lastFocus = useRef<Point | null>(null);
    /** Google has drawn its tiles at least once (Android reports it only once). */
    const tiles = useRef(false);
    /** After the next settled move: lift the veil, check something is in view, check the landing. */
    const after = useRef<{
      veil: boolean;
      settled: boolean;
      lifted: (() => void) | null;
      empty: boolean;
      check: {
        id: number;
        point: Point;
        target: ScreenPoint;
        zoom: number;
        from: number;
      } | null;
    }>({
      veil: false,
      settled: false,
      lifted: null,
      empty: false,
      check: null,
    });
    const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
    const later = useCallback((run: () => void, ms: number) => {
      timers.current.push(setTimeout(run, ms));
    }, []);
    /** The current cut's timers (veil in, hold, lift): a newer cut cancels them. */
    const veilTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
    const laterVeil = useCallback((run: () => void, ms: number) => {
      veilTimers.current.push(setTimeout(run, ms));
    }, []);
    /** Resolves a cut still waiting for its veil to close, as dropped. */
    const dropCut = useRef<(() => void) | null>(null);
    /** Bumped by each cut, so an older cut's late move leaves the veil alone. */
    const cutId = useRef(0);
    useEffect(
      () => () => {
        for (const timer of timers.current) clearTimeout(timer);
        for (const timer of veilTimers.current) clearTimeout(timer);
      },
      [],
    );

    const veil = useSharedValue(0);
    const veilStyle = useAnimatedStyle(() => ({ opacity: veil.get() }));
    const liftVeil = useCallback(() => {
      if (!after.current.veil) return;
      after.current.veil = false;
      veil.set(withTiming(0, { duration: VEIL_OUT_MS, easing: ease.out }));
      const lifted = after.current.lifted;
      after.current.lifted = null;
      lifted?.();
    }, [veil]);

    const currentZoom = useCallback(
      () => zoomForRegion(regionRef.current, size.current?.width ?? width),
      [width],
    );

    /**
     * Where the map draws its camera centre right now, and the zoom it shows.
     * Measured, so MapKit's margins and the safe area are already in it.
     */
    const measure = useCallback(async () => {
      const view = map.current;
      if (!view) return null;
      const camera = await view.getCamera();
      const anchor = await view.pointForCoordinate(camera.center);
      if (camera.zoom !== undefined)
        return { camera, anchor, zoom: camera.zoom };
      // MapKit reports an altitude, not a zoom: measure it on screen.
      const aside = {
        latitude: camera.center.latitude,
        longitude:
          camera.center.longitude + regionRef.current.longitudeDelta / 4,
      };
      const beside = await view.pointForCoordinate(aside);
      const zoom =
        measuredZoom(
          mapPoint(camera.center),
          mapPoint(aside),
          anchor,
          beside,
        ) ?? currentZoom();
      return { camera, anchor, zoom };
    }, [currentZoom]);

    /**
     * One camera move for both basemaps: `focus` drawn at `target` at `zoom`
     * (null keeps the zoom), north up. Resolves whether it moved.
     */
    const moveTo = useCallback(
      async (
        focus: Point,
        zoom: number | null,
        target: ScreenPoint,
        animated: boolean,
      ) => {
        const id = moveId.current;
        const measured = await measure().catch(() => null);
        const view = map.current;
        if (!measured || !view || id !== moveId.current) return false;
        const to = zoom ?? measured.zoom;
        const center = latLng(
          anchoredCenter(focus, to, measured.anchor, target),
        );
        const { altitude } = measured.camera;
        const camera: Partial<Camera> = usesGoogleMaps()
          ? { center, zoom: to, heading: 0, pitch: 0 }
          : {
              center,
              heading: 0,
              pitch: 0,
              ...(altitude === undefined
                ? {}
                : { altitude: altitudeFor(altitude, measured.zoom, to) }),
            };
        if (animated)
          view.animateCamera(camera, { duration: GOOGLE_CAMERA_MS });
        else view.setCamera(camera);
        return true;
      },
      [measure],
    );

    /** Far moves cut under the page colour so no blank tiles fly past. */
    const cut = useCallback(
      (move: () => Promise<boolean>) =>
        new Promise<RevealMotion>((resolve) => {
          if (reduced) {
            void move().then((moved) => resolve(moved ? "cut" : "none"));
            return;
          }
          // This cut takes the veil over: the last one's timers can no longer
          // fade it, and the last one is done (dropped, or landed under it).
          for (const timer of veilTimers.current) clearTimeout(timer);
          veilTimers.current = [];
          dropCut.current?.();
          const lifted = after.current.lifted;
          after.current.veil = false;
          after.current.lifted = null;
          lifted?.();
          veil.set(withTiming(1, { duration: VEIL_IN_MS, easing: ease.out }));
          const id = moveId.current;
          cutId.current += 1;
          const mine = cutId.current;
          dropCut.current = () => resolve("none");
          laterVeil(() => {
            dropCut.current = null;
            if (id !== moveId.current) {
              veil.set(withTiming(0, { duration: VEIL_OUT_MS }));
              resolve("none");
              return;
            }
            after.current.veil = true;
            after.current.settled = false;
            after.current.lifted = () => resolve("cut");
            void move().then((moved) => {
              if (!moved && mine === cutId.current) liftVeil();
            });
            laterVeil(liftVeil, HOLD_MS);
          }, VEIL_IN_MS);
        }),
      [reduced, veil, laterVeil, liftVeil],
    );

    const reveal = useCallback<ProvinceMapHandle["reveal"]>(
      (points, { cover, top, ...options }) =>
        new Promise((resolve) =>
          whenReady(
            () => {
              const view = size.current;
              if (!view) return resolve("none");
              const upper = top ?? chrome.top;
              const target = revealTarget(
                points,
                revealBand(view, upper, cover),
                options,
              );
              if (!target) return resolve("none");
              const band = revealBand(view, upper, cover, target.single);
              const aim = revealPoint(band);
              moveId.current += 1;
              const id = moveId.current;
              lastFocus.current = target.focus;
              const asked = map.current?.pointForCoordinate(
                latLng(target.focus),
              );
              void (asked ?? Promise.reject())
                .catch(() => null)
                .then((onScreen) => {
                  if (id !== moveId.current) return resolve("none");
                  const move = revealMove(
                    target,
                    onScreen,
                    currentZoom(),
                    band,
                    view,
                  );
                  if (move.kind === "none") return resolve("none");
                  const go = (animated: boolean) => {
                    after.current.check = {
                      id,
                      point: target.focus,
                      target: aim,
                      zoom: move.zoom,
                      from: Date.now() + (animated ? INTERRUPTED_MS : 0),
                    };
                    return moveTo(target.focus, move.zoom, aim, animated);
                  };
                  if (move.kind === "cut") {
                    // The person chose to be here: closing does not fly back.
                    rememberId.current += 1;
                    remembered.current = null;
                    cutSince.current = true;
                    resolve(cut(() => go(false)));
                  } else
                    void go(!reduced).then((moved) =>
                      resolve(moved ? "glide" : "none"),
                    );
                });
            },
            () => resolve("none"),
          ),
        ),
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
      void reveal(nearest(points, { lng: longitude, lat: latitude }, NEAREST), {
        cover: chrome.bottom,
      });
    }, [reveal, chrome.bottom]);

    /** After a landed move, a focus more than 6 pt off its target is nudged once. */
    const settleCheck = useCallback(() => {
      const check = after.current.check;
      if (!check || Date.now() < check.from) return;
      after.current.check = null;
      if (check.id !== moveId.current) return;
      void map.current
        ?.pointForCoordinate(latLng(check.point))
        .then((point) => {
          if (check.id !== moveId.current || !offTarget(point, check.target))
            return;
          if (__DEV__)
            console.warn("ProvinceMap: the revealed place landed off target", {
              point,
              target: check.target,
            });
          void moveTo(check.point, check.zoom, check.target, false);
        })
        .catch(() => undefined);
    }, [moveTo]);

    useImperativeHandle(
      ref,
      () => ({
        reveal,
        rememberCamera: () => {
          panned.current = false;
          cutSince.current = false;
          remembered.current = null;
          rememberId.current += 1;
          const id = rememberId.current;
          void map.current
            ?.getCamera()
            .then((camera) => {
              if (id === rememberId.current) remembered.current = camera;
            })
            .catch(() => undefined);
        },
        returnToRememberedCamera: () => {
          moveId.current += 1;
          after.current.check = null;
          const camera = remembered.current;
          remembered.current = null;
          rememberId.current += 1;
          const settle = cutSince.current;
          cutSince.current = false;
          const focus = lastFocus.current;
          const view = size.current;
          if (panned.current || !ready.current || !view) {
            fillIfEmpty();
            return;
          }
          if (settle && focus) {
            // Arrived by a cut: stay, at this zoom, with the place in the
            // middle of the map the sheet no longer covers.
            void moveTo(
              focus,
              null,
              revealPoint(revealBand(view, chrome.top, chrome.bottom, true)),
              !reduced,
            );
            return;
          }
          if (!camera) {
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
            after.current.check = null;
            // Close enough that the stack under the dot has come apart.
            const landing = splitZoom(
              placeIndexRef.current,
              point,
              zoom ?? Math.max(currentZoom(), LOCATE_ZOOM),
            );
            void moveTo(
              point,
              landing,
              bandCenter(revealBand(view, chrome.top, chrome.bottom, true)),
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

    // MapKit adds the safe area to its margins, and the safe area changes
    // when the tab bar hides: pass only what lies beyond it, so the total
    // (and the camera, legal label and compass) stays put. Google takes the
    // chrome as it is.
    const insets = useSafeAreaInsets();
    const mapPadding = useMemo(
      () =>
        usesGoogleMaps()
          ? { top: chrome.top, bottom: chrome.bottom, left: 0, right: 0 }
          : {
              top: Math.max(0, chrome.top - insets.top),
              bottom: Math.max(0, chrome.bottom - insets.bottom),
              left: 0,
              right: 0,
            },
      [chrome.top, chrome.bottom, insets.top, insets.bottom],
    );

    const selectedPlace = selection?.kind === "place" ? selection.id : null;
    const dimmed = selection !== null;

    const markerPoints = useMemo(
      () => traffic.flatMap(trafficMarkerPoints),
      [traffic],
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
      after.current.check = null;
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

    const compact = zoomForRegion(region, width) < COMPACT_ZOOM;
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
          mapPadding={mapPadding}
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
            after.current.settled = true;
            // Google lifts once its tiles are drawn too; MapKit never says,
            // so it lifts a moment after the camera stops.
            if (after.current.veil) {
              if (!usesGoogleMaps()) laterVeil(liftVeil, LIFT_AFTER_MS);
              else if (tiles.current) liftVeil();
            }
            if (after.current.empty) fillIfEmpty();
            settleCheck();
          }}
          onMapLoaded={() => {
            tiles.current = true;
            if (after.current.settled) liftVeil();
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
                    compact={compact}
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
                    void reveal(stack.members, {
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
                  compact={compact}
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

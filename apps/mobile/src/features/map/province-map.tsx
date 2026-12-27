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
  Polyline,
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
import {
  ease,
  mapPalettes,
  PIN_TONES,
  type Scheme,
  useThemeId,
} from "@/ui/theme";
import { basemapProps, usesGoogleMaps } from "./basemap";
import {
  afterMove,
  CAMERA_MS,
  MAP_DEBUG,
  measureAnchor,
  moveCamera,
} from "./camera";
import { clusterIndex, clustersIn, splitZoom, stackForm } from "./clusters";
import {
  type EcoRoute,
  type PlaceFeature,
  SABANETA,
  type TrafficReport,
  type Viewport,
} from "./data";
import { spaced } from "./declutter";
import {
  bandCenter,
  FOCUS_MAX_ZOOM,
  lineCoordinates,
  type MapPoint,
  type MapSize,
  matchesNeedReveal,
  nearest,
  offTarget,
  type RevealKind,
  reachFor,
  regionBounds,
  revealAim,
  revealBand,
  revealMove,
  revealTarget,
  type ScreenPoint,
  zoomForRegion,
} from "./geometry";
import {
  ClusterMarker,
  COMPACT_ZOOM,
  GroundCross,
  hasPhoto,
  PlaceMarker,
  RouteMapOverlay,
  RouteStartMarker,
  THUMB_REACH,
} from "./markers";
import { TrafficLayer, trafficMarkerPoints } from "./traffic-layer";
import { TRAFFIC_REACH } from "./traffic-signs";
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
   * needed. `kind` says what stands on the point: a place's thumbnail or a
   * notice's sign is centred, not its tip; a route is fitted with room for
   * its end discs. Resolves when the move starts (a cut: once the veil has
   * closed, so the sheet rises over it while the tiles load). `centre`: a
   * selection resting at its peek, so a place already in view still glides
   * to the middle of the free map. `mode`: a mode's framing (Rutas), which
   * leaves the selection's return point alone.
   */
  reveal: (
    points: readonly Point[],
    options: {
      cover: number;
      top?: number;
      zoom?: number;
      minZoom?: number;
      maxZoom?: number;
      kind?: RevealKind;
      centre?: boolean;
      mode?: boolean;
    },
  ) => Promise<RevealMotion>;
  /**
   * A filter's matches, after it was turned on: moves only when none is in
   * the free map below `top`, or the ones there sit in one pile. Then the
   * six nearest the map's centre are revealed, no closer than `maxZoom` (15).
   */
  revealMatches: (
    points: readonly Point[],
    options: { top: number; maxZoom?: number },
  ) => Promise<RevealMotion>;
  /** Keeps the camera as it is now, to come back to when a selection closes. */
  rememberCamera: () => void;
  /**
   * Goes back to the remembered camera, unless the person moved the map
   * since. After a cut nothing is remembered: the zoom stays and the last
   * focus settles into the middle of the free map. `duration` lets the move
   * start with the sheet's own (Google; MapKit glides its own way).
   */
  returnToRememberedCamera: (options?: { duration?: number }) => void;
  /**
   * Keeps the camera as it is now for a mode (Rutas), apart from the
   * selection's: opening and closing sheets inside the mode never spend it.
   */
  rememberModeCamera: () => void;
  /**
   * Leaving the mode: back to where the person was before it, unless they
   * moved the map by hand (or went to their location) since. The selection's
   * return point goes with it.
   */
  returnToModeCamera: (options?: { duration?: number }) => void;
  /**
   * Glides to where the person is, close enough that no stack hides the dot,
   * and lands it in the middle of the map nobody covers: below `top` (the
   * filter chips; the search row when omitted) and above `cover` (the tab
   * bar, the offline offer or an open sheet; the chrome when omitted). The
   * landing is checked like a reveal's, so a frame that changes under the
   * move (the tab bar coming back as a sheet leaves) is corrected.
   */
  locate: (
    point: Point,
    options?: { zoom?: number; top?: number; cover?: number },
  ) => void;
};

type ProvinceMapProps = {
  scheme: Scheme;
  showUserLocation: boolean;
  /**
   * What always covers the map: the search row's bottom, and the tab bar
   * with the floating controls above it (the locate button, the offline
   * offer while it shows). It places the legal label and compass and bounds
   * every reveal.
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
  /** Rutas: every route's line is drawn, and a tap on one selects it. */
  routeLines?: boolean;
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
/**
 * After a move lands, every region event this long after the first is
 * checked: margins that land late (the tab bar's safe area) shift the map
 * once more. At most two nudges, the second a short glide.
 */
const SETTLE_WINDOW_MS = 800;
const SETTLE_NUDGES = 2;
const NUDGE_MS = 150;
/** A filter's matches are never framed closer than this. */
const MATCHES_MAX_ZOOM = 15;
/** How far a revealed marker's tile reaches from its point, per kind. */
const REACH = { place: THUMB_REACH, traffic: TRAFFIC_REACH };
/** A far reveal cuts under the basemap's ground colour: in, cut, out. */
const VEIL_IN_MS = 160;
const VEIL_OUT_MS = 220;
/**
 * A cut lands this many zoom levels wide of its target, on the same spot,
 * and glides in as the veil lifts: it arrives with the same ease as a near
 * reveal instead of snapping into place.
 */
const CUT_EASE_ZOOM = 1;
/** Longest wait for the first photos, or for a move to report it settled. */
const HOLD_MS = 600;
/**
 * A cut's veil never stays longer than this, even if the camera never says
 * it stopped. Lifting at `HOLD_MS` regardless showed the new spot's blank
 * tiles when a link opened the app (cold tiles load slower than a cached
 * in-app hop).
 */
const VEIL_GIVE_UP_MS = 1600;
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
      routeLines = false,
    },
    ref,
  ) {
    const map = useRef<MapView>(null);
    const reduced = useReducedMotion();
    const { width, height } = useWindowDimensions();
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
    /** Where the person was before a mode (Rutas) framed its lines. */
    const modeCamera = useRef<{
      camera: Camera | null;
      panned: boolean;
    } | null>(null);
    /** What the last reveal focused, to settle it when the sheet closes. */
    const lastFocus = useRef<{
      point: Point;
      single: boolean;
      kind: RevealKind;
    } | null>(null);
    /** Google has drawn its tiles at least once (Android reports it only once). */
    const tiles = useRef(false);
    /** After the next settled move: lift the veil, check something is in view, check the landing. */
    const after = useRef<{
      veil: boolean;
      settled: boolean;
      empty: boolean;
      check: {
        id: number;
        point: Point;
        target: ScreenPoint;
        zoom: number;
        /** Region events before this are the move it interrupted. */
        from: number;
        /** Set by the first landing; the check disarms after it. */
        until: number | null;
        nudges: number;
        busy: boolean;
      } | null;
    }>({
      veil: false,
      settled: false,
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
    /** Early (cold) reveals still holding the veil, and their give-up timers. */
    const earlyPending = useRef(0);
    const earlyTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
    /** Bumped by each cut, so an older cut's late move leaves the veil alone. */
    const cutId = useRef(0);
    /**
     * MapKit can swallow an animated move's "region finished": each animated
     * move publishes the region itself if no event came (`afterMove`).
     */
    const sync = useRef<ReturnType<typeof afterMove> | null>(null);
    const publishRegion = useRef<(region: Region) => void>(() => undefined);
    const track = useCallback((duration?: number) => {
      const view = map.current;
      sync.current?.cancel();
      sync.current = view
        ? afterMove(view, (region) => publishRegion.current(region), {
            duration,
          })
        : null;
    }, []);
    useEffect(
      () => () => {
        for (const timer of timers.current) clearTimeout(timer);
        for (const timer of veilTimers.current) clearTimeout(timer);
        for (const timer of earlyTimers.current) clearTimeout(timer);
        sync.current?.cancel();
      },
      [],
    );

    const veil = useSharedValue(0);
    const veilStyle = useAnimatedStyle(() => ({ opacity: veil.get() }));
    /** A cut's glide in, started as its veil lifts. */
    const easeIn = useRef<(() => void) | null>(null);
    const liftVeil = useCallback(() => {
      if (!after.current.veil) return;
      after.current.veil = false;
      veil.set(withTiming(0, { duration: VEIL_OUT_MS, easing: ease.out }));
      const glide = easeIn.current;
      easeIn.current = null;
      glide?.();
    }, [veil]);

    const currentZoom = useCallback(
      () => zoomForRegion(regionRef.current, size.current?.width ?? width),
      [width],
    );

    /**
     * One camera move for both basemaps (`moveCamera`), dropped if a newer
     * move started while the map was measured. An animated move publishes
     * its region even if MapKit never reports it.
     */
    const moveTo = useCallback(
      async (
        focus: Point,
        zoom: number | null,
        target: ScreenPoint,
        animated: boolean,
        duration?: number,
      ) => {
        const view = map.current;
        if (!view) return false;
        const id = moveId.current;
        const moved = await moveCamera(view, {
          focus,
          zoom,
          target,
          animated,
          duration,
          current: () => id === moveId.current && map.current === view,
        });
        if (moved && animated) track(duration);
        return moved;
      },
      [track],
    );

    /**
     * Far moves cut under the basemap's ground colour so no blank tiles fly
     * past. The cut resolves once the veil has closed and the camera is
     * moving, so the sheet rises over the veil while the tiles load.
     */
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
          for (const timer of earlyTimers.current) clearTimeout(timer);
          earlyTimers.current = [];
          earlyPending.current = 0;
          dropCut.current?.();
          after.current.veil = false;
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
            void move().then((moved) => {
              resolve(moved ? "cut" : "none");
              if (!moved && mine === cutId.current) liftVeil();
            });
            // The veil lifts once the camera has stopped and the tiles are
            // in (`regionSettled`, `onMapLoaded`); these are only the
            // fallbacks for a move that never reports.
            laterVeil(() => {
              if (after.current.settled) liftVeil();
            }, HOLD_MS);
            laterVeil(liftVeil, VEIL_GIVE_UP_MS);
          }, VEIL_IN_MS);
        }),
      [reduced, veil, laterVeil, liftVeil],
    );

    const reveal = useCallback<ProvinceMapHandle["reveal"]>(
      (points, { cover, top, kind = "place", centre, mode, ...options }) =>
        new Promise((resolve) => {
          // Asked before the map can move (a link opening the app cold): the
          // opening framing is veiled from its first frame, so the cut that
          // follows never shows it and then snaps away over blank tiles. A
          // reveal that turns out not to cut lifts it again at once.
          const early = !reduced && !(ready.current && size.current);
          let holding = early;
          if (early) {
            veil.set(1);
            earlyPending.current += 1;
            // The map can never stay covered if it never reports ready.
            earlyTimers.current.push(setTimeout(unveil, VEIL_GIVE_UP_MS));
          }
          function unveil() {
            if (holding) {
              holding = false;
              earlyPending.current = Math.max(0, earlyPending.current - 1);
            }
            if (!early || earlyPending.current > 0) return;
            if (after.current.veil || dropCut.current) return;
            after.current.veil = true;
            liftVeil();
          }
          const done = (motion: RevealMotion) => {
            if (motion !== "cut") unveil();
            resolve(motion);
          };
          whenReady(
            () => {
              const view = size.current;
              if (!view) return done("none");
              const upper = top ?? chrome.top;
              const route = kind === "route";
              const target = revealTarget(
                points,
                revealBand(view, upper, cover, route),
                { ...options, kind, reach: reachFor(kind, REACH) },
              );
              if (!target) return done("none");
              const band = revealBand(
                view,
                upper,
                cover,
                target.single || route,
              );
              const aim = revealAim(band, target.single, kind, REACH);
              moveId.current += 1;
              const id = moveId.current;
              lastFocus.current = {
                point: target.focus,
                single: target.single,
                kind,
              };
              const asked = map.current?.pointForCoordinate(
                latLng(target.focus),
              );
              void (asked ?? Promise.reject())
                .catch(() => null)
                .then((onScreen) => {
                  if (id !== moveId.current) return done("none");
                  const move = revealMove(
                    target,
                    onScreen,
                    currentZoom(),
                    band,
                    view,
                    centre ? aim : undefined,
                    reachFor(kind, REACH),
                  );
                  if (move.kind === "none") return done("none");
                  const go = (animated: boolean, zoom = move.zoom) => {
                    after.current.check = {
                      id,
                      point: target.focus,
                      target: aim,
                      zoom,
                      from: Date.now() + (animated ? INTERRUPTED_MS : 0),
                      until: null,
                      nudges: 0,
                      busy: false,
                    };
                    return moveTo(target.focus, zoom, aim, animated);
                  };
                  if (move.kind === "cut") {
                    // The person chose to be here: closing does not fly back.
                    // A mode's framing keeps its own return point instead.
                    if (!mode) {
                      rememberId.current += 1;
                      remembered.current = null;
                      cutSince.current = true;
                    }
                    if (reduced) {
                      resolve(cut(() => go(false)));
                      return;
                    }
                    // Wide of the target under the veil, then in as it lifts,
                    // on the same spot, so only the zoom moves.
                    easeIn.current = () => {
                      if (id === moveId.current) void go(true);
                    };
                    resolve(
                      cut(() =>
                        go(false, Math.max(move.zoom - CUT_EASE_ZOOM, 0)),
                      ),
                    );
                  } else
                    void go(!reduced).then((moved) =>
                      done(moved ? "glide" : "none"),
                    );
                });
            },
            () => done("none"),
          );
        }),
      [
        whenReady,
        chrome.top,
        currentZoom,
        moveTo,
        cut,
        reduced,
        veil,
        liftVeil,
      ],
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

    // Development only: what the margins were when a landing was checked.
    const margins = useRef({ insetsBottom: 0, paddingBottom: 0 });

    /**
     * After a move lands, every region event for 800 ms checks the focus: more
     * than 6 pt off its target is nudged, at most twice (the first at once,
     * the second in a short glide).
     */
    const settleCheck = useCallback(() => {
      const check = after.current.check;
      const view = map.current;
      if (!check || !view || check.busy || Date.now() < check.from) return;
      const now = Date.now();
      if (check.id !== moveId.current || (check.until && now > check.until)) {
        after.current.check = null;
        return;
      }
      check.until ??= now + SETTLE_WINDOW_MS;
      check.busy = true;
      void view
        .pointForCoordinate(latLng(check.point))
        .then(async (point) => {
          check.busy = false;
          if (after.current.check !== check || check.id !== moveId.current)
            return;
          const off = offTarget(point, check.target);
          if (MAP_DEBUG)
            console.log("ProvinceMap: settle check", {
              point,
              target: check.target,
              off,
              nudges: check.nudges,
            });
          if (!off || check.nudges >= SETTLE_NUDGES) return;
          check.nudges += 1;
          if (__DEV__)
            console.warn("ProvinceMap: the revealed place landed off target", {
              point,
              target: check.target,
              nudge: check.nudges,
              ...margins.current,
              anchor: await measureAnchor(view),
            });
          if (check.id !== moveId.current) return;
          void moveTo(
            check.point,
            check.zoom,
            check.target,
            check.nudges === SETTLE_NUDGES && !reduced,
            NUDGE_MS,
          );
        })
        .catch(() => {
          check.busy = false;
        });
    }, [moveTo, reduced]);

    /**
     * A filter's matches: move only when none is in the free map, or the
     * ones in it sit in one pile; then open the six nearest the centre.
     */
    const revealMatches = useCallback<ProvinceMapHandle["revealMatches"]>(
      (points, { top, maxZoom = MATCHES_MAX_ZOOM }) =>
        new Promise((resolve) =>
          whenReady(
            () => {
              const view = size.current;
              const mapView = map.current;
              if (!view || !mapView || points.length === 0)
                return resolve("none");
              const band = revealBand(view, top, chrome.bottom);
              // Only points near the view can be in it: half a view of margin
              // covers a turned map.
              const [west, south, east, north] = regionBounds(
                regionRef.current,
              );
              const x = (east - west) / 2;
              const y = (north - south) / 2;
              const near = points.filter(
                ({ lng, lat }) =>
                  lng >= west - x &&
                  lng <= east + x &&
                  lat >= south - y &&
                  lat <= north + y,
              );
              void Promise.all(
                near.map((point) =>
                  mapView.pointForCoordinate(latLng(point)).catch(() => null),
                ),
              ).then((onScreen) => {
                if (!matchesNeedReveal(onScreen, band)) return resolve("none");
                const { latitude, longitude } = regionRef.current;
                resolve(
                  reveal(
                    nearest(points, { lng: longitude, lat: latitude }, NEAREST),
                    { cover: chrome.bottom, top, maxZoom },
                  ),
                );
              });
            },
            () => resolve("none"),
          ),
        ),
      [whenReady, chrome.bottom, reveal],
    );

    useImperativeHandle(
      ref,
      () => ({
        reveal,
        revealMatches,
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
        returnToRememberedCamera: ({ duration = CAMERA_MS } = {}) => {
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
            const band = revealBand(
              view,
              chrome.top,
              chrome.bottom,
              focus.single || focus.kind === "route",
            );
            void moveTo(
              focus.point,
              null,
              revealAim(band, focus.single, focus.kind, REACH),
              !reduced,
              duration,
            );
            return;
          }
          if (!camera) {
            fillIfEmpty();
            return;
          }
          after.current.empty = true;
          if (reduced) map.current?.setCamera(camera);
          else {
            map.current?.animateCamera(camera, { duration });
            track(duration);
          }
          later(() => {
            if (after.current.empty) fillIfEmpty();
          }, HOLD_MS);
        },
        rememberModeCamera: () => {
          const slot = { camera: null as Camera | null, panned: false };
          modeCamera.current = slot;
          void map.current
            ?.getCamera()
            .then((camera) => {
              if (modeCamera.current === slot) slot.camera = camera;
            })
            .catch(() => undefined);
        },
        returnToModeCamera: ({ duration = CAMERA_MS } = {}) => {
          const slot = modeCamera.current;
          modeCamera.current = null;
          remembered.current = null;
          rememberId.current += 1;
          cutSince.current = false;
          const camera = slot?.camera;
          if (!camera || slot.panned || !ready.current) return;
          moveId.current += 1;
          after.current.check = null;
          if (reduced) map.current?.setCamera(camera);
          else {
            map.current?.animateCamera(camera, { duration });
            track(duration);
          }
        },
        locate: (point, { zoom, top, cover } = {}) => {
          // Going to where you are is a move of your own, like a pan.
          if (modeCamera.current) modeCamera.current.panned = true;
          // Asked for before the map could show it (the first fix at
          // launch): it opens there, with no flight over blank tiles.
          const live = ready.current && size.current !== null;
          whenReady(() => {
            const view = size.current;
            if (!view) return;
            moveId.current += 1;
            // Close enough that the stack under the dot has come apart.
            const landing = splitZoom(
              placeIndexRef.current,
              point,
              zoom ?? Math.max(currentZoom(), LOCATE_ZOOM),
            );
            const target = bandCenter(
              revealBand(view, top ?? chrome.top, cover ?? chrome.bottom, true),
            );
            const animated = live && !reduced;
            after.current.check = {
              id: moveId.current,
              point,
              target,
              zoom: landing,
              from: Date.now() + (animated ? INTERRUPTED_MS : 0),
              until: null,
              nudges: 0,
              busy: false,
            };
            void moveTo(point, landing, target, animated);
          });
        },
      }),
      [
        reveal,
        revealMatches,
        fillIfEmpty,
        reduced,
        later,
        whenReady,
        moveTo,
        track,
        currentZoom,
        chrome.top,
        chrome.bottom,
      ],
    );

    // MapKit adds the safe area to its margins, and the safe area changes
    // when the tab bar hides: pass only what lies beyond it, so the total
    // (and the camera, legal label and compass) stays put. Google takes the
    // chrome as it is. The chrome's bottom includes the floating controls, so
    // the label and logo, which sit on the bottom margin, stay clear of the
    // offline offer and level with the locate button; when the offer comes
    // or goes the camera shifts once. (MapKit's `legalLabelInsets` moves a
    // label iOS 26 no longer has.)
    const insets = useSafeAreaInsets();
    const mapPadding = useMemo(
      () =>
        usesGoogleMaps()
          ? {
              top: chrome.top,
              bottom: chrome.bottom,
              left: 0,
              right: 0,
            }
          : {
              top: Math.max(0, chrome.top - insets.top),
              bottom: Math.max(0, chrome.bottom - insets.bottom),
              left: 0,
              right: 0,
            },
      [chrome.top, chrome.bottom, insets.top, insets.bottom],
    );
    margins.current = {
      insetsBottom: insets.bottom,
      paddingBottom: mapPadding.bottom,
    };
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

    /** The camera stopped: from the map's event, or published after a swallowed one. */
    const regionSettled = (current: Region) => {
      sync.current?.arrived();
      sync.current = null;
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
    };
    publishRegion.current = regionSettled;

    const handPan = () => {
      panned.current = true;
      if (modeCamera.current) modeCamera.current.panned = true;
      after.current.check = null;
      onPanDrag();
    };

    // MapKit reports a tap on a line (a road stretch, a route) to the line
    // and then to the map: the map's tap must not close what the line opened.
    const overlayPress = useRef(false);
    const selectOverlay = (next: MapSelection) => {
      overlayPress.current = true;
      requestAnimationFrame(() => {
        overlayPress.current = false;
      });
      onSelect(next);
    };

    const zoom = zoomForRegion(region, width);
    const compact = zoom < COMPACT_ZOOM;
    const form = stackForm(zoom);
    // Development only: a cross on each marker's coordinate, to check that
    // tips, signs and stacks touch their place.
    const grounds: readonly Point[] = !MAP_DEBUG
      ? []
      : route
        ? stops
        : [
            ...visible.singles,
            ...visible.stacks,
            ...markerPoints,
            ...routes.flatMap((item) => item.path.slice(0, 1)),
          ];
    const crosses = MAP_DEBUG
      ? new Set(grounds.map(({ lng, lat }) => `${lng},${lat}`))
      : null;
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
          onRegionChangeComplete={regionSettled}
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
            onSelect={(id) => selectOverlay({ kind: "traffic", id })}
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
              {routeLines
                ? routes.map((item) =>
                    item.path.length > 1 ? (
                      <Polyline
                        key={`line-${item.id}`}
                        coordinates={lineCoordinates(item.path)}
                        strokeColor={PIN_TONES.trail}
                        strokeWidth={4}
                        lineCap="round"
                        lineJoin="round"
                        tappable
                        zIndex={2}
                        onPress={() =>
                          selectOverlay({ kind: "route", id: item.id })
                        }
                      />
                    ) : null,
                  )
                : null}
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
                    above={routeLines}
                    onPress={() => onSelect({ kind: "route", id: item.id })}
                  />
                );
              })}
              {visible.stacks.map((stack) => (
                <ClusterMarker
                  key={`stack-${stack.stack.map((place) => place.id).join("-")}-${stack.count}-${form}-${look}`}
                  lng={stack.lng}
                  lat={stack.lat}
                  count={stack.count}
                  stack={stack.stack.map((place) => place.marker)}
                  form={form}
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
          {crosses
            ? [...crosses].map((key) => {
                const [lng = 0, lat = 0] = key.split(",").map(Number);
                return <GroundCross key={`cross-${key}`} lng={lng} lat={lat} />;
              })
            : null}
        </MapView>
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: usesGoogleMaps()
                ? mapPalettes[scheme].ground
                : mapPalettes[scheme].appleGround,
            },
            veilStyle,
          ]}
        />
      </View>
    );
  },
);

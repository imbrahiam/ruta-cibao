import { ORPCError } from "@orpc/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Location from "expo-location";
import { useFocusEffect, useIsFocused, useRoute } from "expo-router";
import { useNavigationState } from "expo-router/react-navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BackHandler,
  Linking,
  Platform,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  View,
} from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { useTranslations } from "use-intl";
import { isNetworkError } from "@/features/offline/fallback";
import { SavedCopyNotice } from "@/features/offline/saved-copy-notice";
import { placeDetailOptions } from "@/features/places/place-data";
import { useHiddenTargets } from "@/features/safety/hidden-targets";
import { orpc } from "@/lib/api";
import { queryState } from "@/lib/query";
import { haptic } from "@/ui/pressable";
import { ErrorStateView, Skeleton } from "@/ui/states";
import { IconButton } from "@/ui/surfaces";
import { Chip } from "@/ui/tags";
import {
  curve,
  PIN_TONES,
  radius,
  space,
  timing,
  useTheme,
  withAlpha,
} from "@/ui/theme";
import { useToast, useToastTopInset } from "@/ui/toast";
import {
  categoriesOf,
  type EcoRoute,
  type PlaceFeature,
  placeFeatureFromDetail,
  placePoint,
  routeDetailOptions,
  type TrafficReport,
  useMapRoutes,
  useMunicipalityNames,
  usePlaceCollection,
  useTraffic,
  type Viewport,
} from "./data";
import { useMapFocus } from "./focus";
import { MapSearchBar, SEARCH_ROW_HEIGHT } from "./map-search-bar";
import {
  HOME_INSET,
  MapSheet,
  SHEET_MS,
  type SheetItem,
  sheetItemKey,
} from "./map-sheet";
import { OfflineOffer } from "./offline-offer";
import {
  type MapSelection,
  ProvinceMap,
  type ProvinceMapHandle,
} from "./province-map";
import { useTrailStops } from "./route-panel";
import { setMapSheetOpen } from "./sheet-state";
import {
  currentProvincePoint,
  lastKnownProvincePoint,
  refreshLocationPermission,
  useLocationGrant,
  useLocationPermission,
} from "./use-location-permission";

const EMPTY = [] as const;
const CONTROL_SIZE = 48;
/** The locate control rides this far above the sheet's edge. */
const CONTROL_GAP = 12;
/** It fades out over this distance before it would reach the search row. */
const CONTROL_FADE = 80;
/** A filter only moves the map at or wider than street level. */
const FILTER_MAX_ZOOM = 15;
/** A selected route is framed no closer than this. */
const ROUTE_MAX_ZOOM = 16;
/**
 * The offline offer waits for a calm moment: the map in front, nothing
 * selected and nobody moving it, for this long.
 */
const CALM_MS = 8000;
/** Where "my location" lands. */
const LOCATE_ZOOM = 15;
/** The first grant's payoff waits for the welcome to finish fading. */
const GRANT_DELAY = 250;
/** The first reveal waits this long at most for the tab bar to step aside. */
const BAR_WAIT = 400;

/** A linked target that exists no more, or not for this person. */
class LinkGone extends Error {}

function isGone(error: unknown): boolean {
  return (
    error instanceof LinkGone ||
    (error instanceof ORPCError && error.code === "NOT_FOUND")
  );
}

type LinkedTarget =
  | { kind: "place"; place: PlaceFeature }
  | { kind: "route"; route: EcoRoute }
  | { kind: "traffic"; id: string };

function routePaths(routes: readonly EcoRoute[]) {
  return routes.flatMap(({ path }) => path);
}

export function MapScreen() {
  const t = useTranslations();
  const { colors, scheme } = useTheme();
  const { top, bottom, left, right } = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const focused = useIsFocused();
  // Mapa is the selected tab, even while a page pushed from the sheet covers it.
  const routeKey = useRoute().key;
  const mapSelected = useNavigationState(
    (state) => state.routes[state.index]?.key === routeKey,
  );
  const toast = useToast();
  const client = useQueryClient();
  const hidden = useHiddenTargets();
  const map = useRef<ProvinceMapHandle>(null);
  const chipRow = useRef<ScrollViewInstance>(null);
  const chipX = useRef(new Map<string, number>());
  const { request, consume } = useMapFocus();
  const handledRequest = useRef<typeof request>(null);
  const [viewport, setViewport] = useState<Viewport | null>(null);
  const [height, setHeight] = useState(0);
  const [selection, setSelection] = useState<MapSelection | null>(null);
  const current = useRef<MapSelection | null>(null);
  const [linked, setLinked] = useState<LinkedTarget | null>(null);
  const linkedTrafficId = linked?.kind === "traffic" ? linked.id : null;
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [routesOnly, setRoutesOnly] = useState(false);
  /** Rutas went off while a sheet was open: its close goes back to before Rutas. */
  const modeReturn = useRef(false);
  /** A category just turned on: its places are revealed once they are known. */
  const revealCategory = useRef<string | null>(null);
  const granted = useLocationGrant();
  const location = useLocationPermission();
  const [following, setFollowing] = useState(false);
  const locating = useRef(false);
  /** The locate button waits on the permission prompt or the fix. */
  const [locatingShown, setLocatingShown] = useState(false);
  const interacted = useRef(false);
  const requestVersion = useRef(0);
  const places = usePlaceCollection();
  const routes = useMapRoutes();
  const allTraffic: readonly TrafficReport[] =
    useTraffic(viewport, focused) ?? EMPTY;
  const directTraffic = useQuery({
    ...orpc.traffic.detail.queryOptions({
      input: { id: linkedTrafficId ?? "" },
    }),
    enabled: focused && linkedTrafficId !== null,
    refetchInterval: focused ? 60_000 : false,
  });
  const linkedTraffic =
    directTraffic.error && !isNetworkError(directTraffic.error)
      ? null
      : directTraffic.data;
  const names = useMunicipalityNames();
  const categories = useMemo(() => categoriesOf(places.data), [places.data]);
  const allPlaces: readonly PlaceFeature[] = places.data?.features ?? EMPTY;
  const allRoutes = routes.data ?? EMPTY;

  const place =
    selection?.kind === "place"
      ? (allPlaces.find((item) => item.properties.id === selection.id) ??
        (linked?.kind === "place" &&
        linked.place.properties.id === selection.id &&
        !hidden.places.has(linked.place.properties.slug)
          ? linked.place
          : null))
      : null;
  const route =
    selection?.kind === "route"
      ? (allRoutes.find((item) => item.id === selection.id) ??
        (linked?.kind === "route" &&
        linked.route.id === selection.id &&
        !hidden.routes.has(linked.route.id)
          ? linked.route
          : null))
      : null;
  const report =
    selection?.kind === "traffic"
      ? (allTraffic.find((item) => item.id === selection.id) ??
        (linkedTraffic?.id === selection.id &&
        linkedTraffic.state === "active" &&
        !hidden.traffic.has(linkedTraffic.id)
          ? linkedTraffic
          : null))
      : null;
  const stops = useTrailStops(route, allPlaces);
  const sheetItem = useMemo<SheetItem | null>(
    () =>
      place
        ? { kind: "place", place }
        : route
          ? { kind: "route", route, stops }
          : report
            ? { kind: "traffic", report }
            : null,
    [place, route, stops, report],
  );
  const sheetKey = sheetItem ? sheetItemKey(sheetItem) : null;

  // Rutas is a mode: places step back unless a category is on too.
  const visiblePlaces = useMemo(() => {
    const visible = categoryIds.length
      ? allPlaces.filter((item) =>
          categoryIds.includes(item.properties.category),
        )
      : routesOnly
        ? EMPTY
        : allPlaces;
    return place && !visible.includes(place) ? [...visible, place] : visible;
  }, [allPlaces, categoryIds, routesOnly, place]);
  const visibleTraffic = useMemo(
    () =>
      report && !allTraffic.includes(report)
        ? [...allTraffic, report]
        : allTraffic,
    [allTraffic, report],
  );
  const visibleRoutes = !categoryIds.length || routesOnly ? allRoutes : EMPTY;

  // Native tabs inset the Android screen and expose the iOS bar through the
  // safe area. The widest value is the bar's: it stays the map's bottom chrome
  // while the bar steps aside for the sheet, so nothing moves.
  const tabInset = Platform.OS === "ios" ? bottom : 0;
  const [tabBarInset, setTabBarInset] = useState(tabInset);
  useEffect(() => {
    if (tabInset > tabBarInset) setTabBarInset(tabInset);
  }, [tabInset, tabBarInset]);
  const searchBottom = top + space.sm + SEARCH_ROW_HEIGHT;
  // The floating controls over the bottom of the map (the locate button, and
  // the offline offer under it while it shows) count as chrome: every reveal
  // lands its pins above them, and the map's padding, legal label included,
  // clears them.
  const [offerHeight, setOfferHeight] = useState(0);
  const offerSpace = offerHeight ? offerHeight + CONTROL_GAP : 0;
  const chrome = useMemo(
    () => ({
      top: searchBottom,
      bottom: tabBarInset + offerSpace + CONTROL_GAP + CONTROL_SIZE,
    }),
    [searchBottom, tabBarInset, offerSpace],
  );
  useToastTopInset(searchBottom);
  // Where the filter chips end: a filter's results land below them.
  const chips = useRef({ top: 0, row: 0 });
  // Where "my location" lands: the middle of the map between the filter
  // chips and the tab bar (or the offline offer above it). The locate button
  // is a corner control, not a cover: counting it pushed the dot up.
  const locateBand = () => ({
    top: Math.max(searchBottom, chips.current.top + chips.current.row),
    cover: tabBarInset + offerSpace,
  });
  const locateBandRef = useRef(locateBand);
  locateBandRef.current = locateBand;

  // The tab bar steps aside from a selection until the sheet has slid away,
  // and only while Mapa is the selected tab.
  const [sheetUp, setSheetUp] = useState(false);
  const up = useRef(false);
  /** Until when the first reveal waits for the bar (0: it does not). */
  const barWaitUntil = useRef(0);
  /** A person's close has started the camera back while the sheet slides away. */
  const returning = useRef(false);
  /** The item the sheet may rise for: set once the camera has started moving. */
  const [presented, setPresented] = useState<string | null>(null);
  /** The open sheet's resting height and the detent it is at or heading for. */
  const [sheetCover, setSheetCover] = useState<{
    key: string;
    peek: number;
    detent: number | null;
  } | null>(null);
  useEffect(() => {
    setMapSheetOpen(mapSelected && sheetUp);
  }, [mapSelected, sheetUp]);
  useEffect(() => () => setMapSheetOpen(false), []);

  const show = useCallback((next: MapSelection) => {
    if (!up.current) {
      // A selection from none: the camera returns here when the sheet closes.
      up.current = true;
      setSheetUp(true);
      map.current?.rememberCamera();
      barWaitUntil.current = Date.now() + BAR_WAIT;
    } else if (returning.current) {
      // Picked again while the last sheet slid away: come back to here.
      map.current?.rememberCamera();
    }
    returning.current = false;
    current.current = next;
    setSelection(next);
  }, []);

  const clearSelection = useCallback(() => {
    requestVersion.current += 1;
    current.current = null;
    setSelection(null);
    setLinked(null);
    setPresented(null);
    // The next opening, of this item too, measures its sheet afresh and
    // reveals it again: cleared and chosen again in one go, the screen never
    // renders without a sheet key, so the last reveal must be forgotten here
    // or the same place at the same height would never rise.
    setSheetCover(null);
    revealed.current = null;
  }, []);

  const sheetClosed = useCallback(() => {
    if (current.current || !up.current) return;
    up.current = false;
    setSheetUp(false);
    returning.current = false;
  }, []);

  const select = useCallback(
    (next: MapSelection | null) => {
      interacted.current = true;
      setFollowing(false);
      if (next) {
        requestVersion.current += 1;
        const before = current.current;
        if (!before || before.kind !== next.kind || before.id !== next.id)
          void haptic("selection");
        show(next);
      } else if (current.current) {
        // The person closed it: the map starts back with the sheet going down.
        returning.current = true;
        clearSelection();
        if (modeReturn.current) {
          modeReturn.current = false;
          map.current?.returnToModeCamera({ duration: SHEET_MS });
        } else map.current?.returnToRememberedCamera({ duration: SHEET_MS });
      }
    },
    [show, clearSelection],
  );
  const dismiss = useCallback(() => select(null), [select]);

  // The query's hidden-target filter also invalidates an already-open sheet.
  useEffect(() => {
    if (selection && !place && !route && !report) clearSelection();
  }, [selection, place, route, report, clearSelection]);

  // The camera moves once the sheet's header is measured, so the pin lands
  // in the map the sheet leaves uncovered, and follows the sheet from detent
  // to detent: a focus the new height would cover glides above it.
  const onPeek = useCallback(
    (key: string, peek: number) =>
      setSheetCover((now) =>
        now?.key !== key
          ? { key, peek, detent: null }
          : now.peek === peek
            ? now
            : { ...now, peek },
      ),
    [],
  );
  const onDetent = useCallback(
    (key: string, detent: number) =>
      setSheetCover((now) =>
        now?.key !== key || now.detent === detent ? now : { ...now, detent },
      ),
    [],
  );
  const cover =
    sheetCover && sheetCover.key === sheetKey
      ? (sheetCover.detent ?? sheetCover.peek)
      : null;
  // At its peek the selection is centred in the free map; at a taller detent
  // it only moves if the sheet would cover it.
  const centre = cover !== null && cover === sheetCover?.peek;
  const revealed = useRef<string | null>(null);
  const shownKey = useRef<string | null>(null);
  shownKey.current = sheetKey;
  const [barWaited, setBarWaited] = useState(0);
  // Android's tab bar leaves as the sheet opens and the screen grows by its
  // height: the band moves, so the pin is revealed again in the new frame.
  const frameKey =
    sheetKey && Platform.OS === "android" ? `${sheetKey}@${height}` : sheetKey;
  const revealKey = frameKey && cover !== null ? `${frameKey}@${cover}` : null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `barWaited` re-runs the wait once it is over
  useEffect(() => {
    if (!sheetKey) revealed.current = null;
    if (
      !focused ||
      !sheetKey ||
      !sheetItem ||
      cover === null ||
      !revealKey ||
      revealed.current === revealKey
    )
      return;
    // On iOS the first reveal waits for the tab bar to step aside, which
    // changes the map's safe area, so the camera aims at the final frame.
    const wait = barWaitUntil.current - Date.now();
    if (Platform.OS === "ios" && wait > 0 && bottom > HOME_INSET + 1) {
      const timer = setTimeout(() => setBarWaited((n) => n + 1), wait);
      return () => clearTimeout(timer);
    }
    barWaitUntil.current = 0;
    revealed.current = revealKey;
    const key = sheetKey;
    const move =
      sheetItem.kind === "place"
        ? map.current?.reveal([placePoint(sheetItem.place)], { cover, centre })
        : sheetItem.kind === "route"
          ? map.current?.reveal(sheetItem.route.path, {
              cover,
              maxZoom: ROUTE_MAX_ZOOM,
              kind: "route",
            })
          : map.current?.reveal([sheetItem.report], {
              cover,
              centre,
              kind: "traffic",
            });
    // The sheet rises once the camera is on its way: map, pin, then sheet.
    void Promise.resolve(move).then(() => {
      if (shownKey.current === key) setPresented(key);
    });
  }, [
    focused,
    sheetItem,
    sheetKey,
    revealKey,
    cover,
    centre,
    bottom,
    barWaited,
  ]);

  useEffect(() => {
    if (!focused || !selection) return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      select(null);
      return true;
    });
    return () => back.remove();
  }, [focused, selection, select]);

  // A category turned on opens its places where the person is looking when
  // none is in the free map, or the ones there sit in one pile. Turning one
  // off never moves the map.
  useEffect(() => {
    const id = revealCategory.current;
    if (!id || !focused || !categoryIds.includes(id)) return;
    const points = allPlaces
      .filter((item) => item.properties.category === id)
      .map(placePoint);
    if (!points.length) return;
    revealCategory.current = null;
    void map.current?.revealMatches(points, {
      top: chips.current.top + chips.current.row + space.md,
      maxZoom: FILTER_MAX_ZOOM,
    });
  }, [focused, categoryIds, allPlaces]);

  /**
   * Rutas on: every route's line, fitted below the chips. Where the person
   * was is kept apart from a selection's return point, so opening and
   * closing routes inside the mode never spends it.
   */
  const showRoutes = useCallback(
    (items: readonly EcoRoute[]) => {
      modeReturn.current = false;
      map.current?.rememberModeCamera();
      if (!items.length) return;
      void map.current?.reveal(routePaths(items), {
        cover: chrome.bottom,
        top: chips.current.top + chips.current.row + space.md,
        maxZoom: FILTER_MAX_ZOOM,
        kind: "route",
        mode: true,
      });
    },
    [chrome.bottom],
  );

  useEffect(() => {
    if (!focused || !request || handledRequest.current === request) return;
    handledRequest.current = request;
    consume();
    interacted.current = true;
    setFollowing(false);
    clearSelection();
    const version = requestVersion.current;
    const isCurrent = () => version === requestVersion.current;
    setCategoryIds(request.kind === "category" ? [request.ref] : []);
    setRoutesOnly(request.kind === "routes");
    modeReturn.current = false;
    revealCategory.current = request.kind === "category" ? request.ref : null;

    const open = async () => {
      if (request.kind === "category") return;
      if (request.kind === "routes") {
        const items = allRoutes.length
          ? allRoutes
          : ((await routes.refetch()).data ?? EMPTY);
        if (isCurrent()) showRoutes(items);
        return;
      }

      const { kind, ref } = request;
      const knownId =
        kind === "place"
          ? allPlaces.find(
              ({ properties }) =>
                properties.slug === ref || properties.id === ref,
            )?.properties.id
          : (kind === "route" ? allRoutes : allTraffic).find(
              (item) => item.id === ref,
            )?.id;
      if (knownId !== undefined) {
        show({ kind, id: knownId });
        return;
      }

      switch (kind) {
        case "place": {
          if (hidden.places.has(ref)) throw new LinkGone("Hidden place");
          const detail = await client.fetchQuery(placeDetailOptions(ref));
          if (!isCurrent()) return;
          setLinked({ kind, place: placeFeatureFromDetail(detail) });
          show({ kind, id: detail.id });
          return;
        }
        case "route": {
          if (hidden.routes.has(ref)) throw new LinkGone("Hidden route");
          const route = await client.fetchQuery(routeDetailOptions(ref));
          if (route.status !== "published" || route.path.length < 2)
            throw new LinkGone("Unavailable route");
          if (!isCurrent()) return;
          setLinked({ kind, route });
          show({ kind, id: route.id });
          return;
        }
        case "traffic": {
          if (hidden.traffic.has(ref)) throw new LinkGone("Hidden report");
          const item = await client.fetchQuery({
            ...orpc.traffic.detail.queryOptions({ input: { id: ref } }),
            networkMode: "always",
            retry: false,
          });
          if (item?.state !== "active") throw new LinkGone("Inactive report");
          if (!isCurrent()) return;
          setLinked({ kind, id: item.id });
          show({ kind, id: item.id });
        }
      }
    };

    void open().catch((error: unknown) => {
      if (!isCurrent()) return;
      // Only a link to something that is gone says so; a dropped connection,
      // a server error or an unreadable keychain must not read as "missing".
      if (!isGone(error)) {
        toast.show({
          title: t(
            isNetworkError(error) ? "common.offline" : "common.errorTitle",
          ),
          tone: "error",
        });
        return;
      }
      const key =
        request.kind === "place"
          ? "place.missingTitle"
          : request.kind === "route"
            ? "routes.missing"
            : request.kind === "traffic"
              ? "map.trafficGone"
              : "common.errorTitle";
      toast.show({ title: t(key), tone: "error" });
    });
  }, [
    focused,
    request,
    consume,
    clearSelection,
    show,
    client,
    allPlaces,
    allRoutes,
    allTraffic,
    hidden,
    routes,
    showRoutes,
    t,
    toast,
  ]);

  // The permission is re-read on focus, so a grant on the welcome (or in
  // Settings) shows the dot at once.
  useFocusEffect(
    useCallback(() => {
      refreshLocationPermission();
    }, []),
  );
  const lastGrant = useRef<boolean | null>(null);
  const grantPayoff = useRef(false);
  useEffect(() => {
    const before = lastGrant.current;
    lastGrant.current = granted;
    if (granted !== true) return;
    if (before === null) {
      // Already allowed at launch: open where the person is, in the province.
      void lastKnownProvincePoint()
        .then((point) => {
          // A link that opened a sheet keeps the map on what it selected.
          if (point && !interacted.current && !current.current)
            map.current?.locate(point, {
              zoom: LOCATE_ZOOM,
              ...locateBandRef.current(),
            });
        })
        .catch(() => undefined); // expected: no fix yet; the map stays on the province.
    } else if (before === false && !locating.current) {
      grantPayoff.current = true;
    }
  }, [granted]);

  // The first grant pays off once the map is in front: the dot, then the map
  // goes to it (when the person is in the province).
  useEffect(() => {
    if (!focused || granted !== true || !grantPayoff.current) return;
    let active = true;
    const timer = setTimeout(
      () => {
        grantPayoff.current = false;
        void currentProvincePoint()
          .then((point) => {
            if (active && point && !current.current && !interacted.current)
              map.current?.locate(point, {
                zoom: LOCATE_ZOOM,
                ...locateBandRef.current(),
              });
          })
          .catch(() => undefined); // expected: no fix yet; the dot still shows.
      },
      reduced ? 0 : GRANT_DELAY,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [focused, granted, reduced]);

  useEffect(() => {
    if (!focused || !following) return;
    let active = true;
    let watch: Location.LocationSubscription | undefined;
    void Location.watchPositionAsync(
      { accuracy: Location.Accuracy.Balanced, distanceInterval: 12 },
      ({ coords }) => {
        if (active)
          map.current?.locate(
            { lat: coords.latitude, lng: coords.longitude },
            locateBandRef.current(),
          );
      },
    )
      .then((subscription) => {
        if (active) watch = subscription;
        else subscription.remove();
      })
      .catch(() => undefined);
    return () => {
      active = false;
      watch?.remove();
    };
  }, [focused, following]);

  const locate = async () => {
    if (locating.current) return;
    if (following) {
      setFollowing(false);
      return;
    }
    locating.current = true;
    setLocatingShown(true);
    const version = ++requestVersion.current;
    interacted.current = true;
    try {
      if (!(await location.request())) {
        toast.show({
          title: t("map.locationDenied"),
          body: t("map.locationDeniedBody"),
          action: {
            label: t("directions.openSettings"),
            icon: "settings",
            onPress: () => void Linking.openSettings(),
          },
        });
        return;
      }
      const { coords } =
        (await Location.getLastKnownPositionAsync({ maxAge: 120_000 })) ??
        (await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
          // Never Google's own "Precisión de la ubicación" dialog: a wall of text.
          mayShowUserSettingsDialog: false,
        }));
      if (version !== requestVersion.current) return;
      clearSelection();
      setFollowing(true);
      // The band as it is now, not as it was when the press began: the
      // chips or the offer may have moved while the fix was awaited.
      map.current?.locate(
        { lat: coords.latitude, lng: coords.longitude },
        locateBandRef.current(),
      );
    } catch {
      toast.show({ title: t("map.locationFailed"), tone: "error" });
    } finally {
      locating.current = false;
      setLocatingShown(false);
    }
  };

  const changeFilter = (update: () => void, chip?: string) => {
    interacted.current = true;
    update();
    const x = chip === undefined ? undefined : chipX.current.get(chip);
    if (x !== undefined)
      chipRow.current?.scrollTo({
        x: Math.max(0, x - space.gutter),
        animated: !reduced,
      });
  };

  // The locate control rides the sheet's edge (or the offer card's) and fades
  // before it would reach the search row; the sheet itself never does.
  const animatedIndex = useSharedValue(-1);
  const animatedPosition = useSharedValue(0);
  const offerBottom = tabBarInset + CONTROL_GAP;
  const restingEdge = height - tabBarInset - offerSpace;
  const [locateHidden, setLocateHidden] = useState(true);
  // No dependency lists: on native the worklets capture what they read.
  const controlTop = useDerivedValue(
    () =>
      Math.min(animatedPosition.value, restingEdge) -
      CONTROL_GAP -
      CONTROL_SIZE,
  );
  const locateStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      controlTop.value,
      [searchBottom, searchBottom + CONTROL_FADE],
      [0, 1],
      Extrapolation.CLAMP,
    ),
    transform: [{ translateY: controlTop.value }],
  }));
  useAnimatedReaction(
    () => controlTop.value < searchBottom + CONTROL_FADE / 2,
    (hide, before) => {
      if (hide !== before) scheduleOnRN(setLocateHidden, hide);
    },
  );

  const placesState = queryState(places);
  const routesState = queryState(routes);
  // Offline with nothing kept, the places wait for the network: say so, never an endless row of skeleton chips.
  const placesFailed = placesState === "error" || placesState === "offline";
  // The routes fail quietly no more: the Rutas chip would just never appear.
  // Offline with a saved copy that kept no routes, there are simply none
  // to show: no failure banner beside the saved-copy notice.
  const routesFailed =
    routesState === "error" ||
    (routesState === "offline" &&
      placesState !== "ready" &&
      placesState !== "empty");
  const failed = placesFailed || routesFailed;

  // A calm moment for the offline offer: it never interrupts a first look,
  // a search or a pan. Once reached it holds for this visit to the map.
  const offerWanted =
    focused &&
    selection === null &&
    Boolean(places.data) &&
    !places.data?.savedCopyAt;
  const [calm, setCalm] = useState(false);
  const calmTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const awaitCalm = useCallback(() => {
    if (calmTimer.current) clearTimeout(calmTimer.current);
    calmTimer.current = setTimeout(() => setCalm(true), CALM_MS);
  }, []);
  useEffect(() => {
    if (!offerWanted || calm) return;
    awaitCalm();
    return () => {
      if (calmTimer.current) clearTimeout(calmTimer.current);
    };
  }, [offerWanted, calm, awaitCalm]);
  useEffect(() => {
    if (!focused) setCalm(false);
  }, [focused]);

  return (
    <View
      style={[styles.screen, { backgroundColor: colors.page }]}
      onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
    >
      <ProvinceMap
        ref={map}
        scheme={scheme}
        showUserLocation={granted === true}
        chrome={chrome}
        places={visiblePlaces}
        routes={visibleRoutes}
        traffic={visibleTraffic}
        routeLines={routesOnly}
        selection={selection}
        route={route}
        stops={stops}
        onSelect={select}
        onViewport={setViewport}
        onPanDrag={() => {
          if (!interacted.current || locating.current)
            requestVersion.current += 1;
          interacted.current = true;
          setFollowing(false);
          if (offerWanted && !calm) awaitCalm();
        }}
      />
      {/* The map runs under the clock and the search row; pins that pass
          there sat on the clock and behind the glass (a green pin smeared
          the bell's glass). A soft page-coloured veil over that band keeps
          what slides under the chrome quiet. The camera's padding already
          keeps every reveal below it. */}
      <View
        pointerEvents="none"
        style={[
          styles.topVeil,
          {
            height: searchBottom + space.md,
            experimental_backgroundImage: `linear-gradient(180deg, ${withAlpha(colors.page, 0.92)} 0%, ${withAlpha(colors.page, 0.7)} 60%, ${withAlpha(colors.page, 0)} 100%)`,
          },
        ]}
      />
      <View
        pointerEvents="box-none"
        style={[
          styles.overlay,
          {
            paddingTop: top + space.sm,
            paddingLeft: left,
            paddingRight: right,
          },
        ]}
      >
        <MapSearchBar />
        {failed ? (
          // The basemap still works: the failure is a row, never a cover.
          <View style={styles.banner}>
            <ErrorStateView
              error={placesFailed ? places.error : routes.error}
              title={t(
                placesFailed
                  ? "map.placesFailedTitle"
                  : "map.routesFailedTitle",
              )}
              offline={placesState === "offline" || routesState === "offline"}
              layout="banner"
              // One retry for everything that failed.
              onRetry={() => {
                if (placesFailed) void places.refetch();
                if (routesFailed) void routes.refetch();
              }}
            />
          </View>
        ) : null}
        <Animated.View
          onLayout={(event) => {
            chips.current.top = event.nativeEvent.layout.y;
          }}
          pointerEvents={selection ? "none" : "box-none"}
          accessibilityElementsHidden={selection !== null}
          importantForAccessibility={selection ? "no-hide-descendants" : "auto"}
          style={{
            gap: space.xs,
            opacity: selection ? 0 : 1,
            transform: [{ translateY: selection && !reduced ? -space.sm : 0 }],
            transitionProperty: ["opacity", "transform"],
            transitionDuration: timing.fast,
            transitionTimingFunction: curve.out,
          }}
        >
          <ScrollView
            ref={chipRow}
            onLayout={(event) => {
              const { y, height } = event.nativeEvent.layout;
              chips.current.row = y + height;
            }}
            horizontal
            keyboardShouldPersistTaps="handled"
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filters}
            alwaysBounceHorizontal={false}
            testID="map-filters"
          >
            {allRoutes.length || categories.length ? (
              <Chip
                label={t("map.all")}
                floating
                selected={!routesOnly && categoryIds.length === 0}
                testID="map-filter-all"
                onPress={() => {
                  if (!routesOnly && categoryIds.length === 0) return;
                  if (routesOnly) {
                    if (current.current) modeReturn.current = true;
                    else map.current?.returnToModeCamera();
                  }
                  revealCategory.current = null;
                  changeFilter(() => {
                    setRoutesOnly(false);
                    setCategoryIds([]);
                  });
                }}
              />
            ) : null}
            {allRoutes.length ? (
              <View
                onLayout={(event) =>
                  chipX.current.set("routes", event.nativeEvent.layout.x)
                }
              >
                <Chip
                  label={t("map.routes")}
                  // `footprints` is the routes' own category glyph (the hiker).
                  category={{ icon: "footprints", color: PIN_TONES.trail }}
                  floating
                  selected={routesOnly}
                  testID="map-filter-routes"
                  onPress={() => {
                    // Off goes back to where the person was before Rutas;
                    // with a sheet open, once it closes, not from under it.
                    if (!routesOnly) showRoutes(allRoutes);
                    else if (current.current) modeReturn.current = true;
                    else map.current?.returnToModeCamera();
                    changeFilter(
                      () => setRoutesOnly(!routesOnly),
                      routesOnly ? undefined : "routes",
                    );
                  }}
                />
              </View>
            ) : null}
            {placesState === "loading" && !categories.length
              ? [0, 1, 2].map((key) => (
                  <Skeleton
                    key={key}
                    width={92}
                    height={40}
                    rounded={radius.pill}
                  />
                ))
              : categories.map((category) => {
                  const selected = categoryIds.includes(category.id);
                  return (
                    <View
                      key={category.id}
                      onLayout={(event) =>
                        chipX.current.set(
                          category.id,
                          event.nativeEvent.layout.x,
                        )
                      }
                    >
                      <Chip
                        label={category.name}
                        category={category}
                        floating
                        selected={selected}
                        testID={`map-filter-${category.id}`}
                        onPress={() => {
                          revealCategory.current = selected
                            ? null
                            : category.id;
                          changeFilter(
                            () =>
                              setCategoryIds((ids) =>
                                ids.includes(category.id)
                                  ? ids.filter((id) => id !== category.id)
                                  : [...ids, category.id],
                              ),
                            selected ? undefined : category.id,
                          );
                        }}
                      />
                    </View>
                  );
                })}
          </ScrollView>
          <SavedCopyNotice
            date={places.data?.savedCopyAt}
            floating
            style={styles.savedCopy}
          />
        </Animated.View>
      </View>
      <OfflineOffer
        visible={offerWanted}
        calm={calm}
        bottom={offerBottom}
        onHeight={setOfferHeight}
      />
      <Animated.View
        pointerEvents={locateHidden ? "none" : "box-none"}
        accessibilityElementsHidden={locateHidden}
        importantForAccessibility={
          locateHidden ? "no-hide-descendants" : "auto"
        }
        style={[styles.locate, { right: right + space.gutter }, locateStyle]}
      >
        <IconButton
          icon={following ? "locateFixed" : "locate"}
          label={t(following ? "map.following" : "map.locate")}
          selected={following}
          loading={locatingShown}
          iconColor={following ? "accentInk" : undefined}
          onPress={() => void locate()}
          haptic="selection"
          variant="glass"
          size={CONTROL_SIZE}
          testID="map-locate"
        />
      </Animated.View>
      <MapSheet
        item={sheetItem}
        presented={presented}
        searchBottom={searchBottom}
        municipality={(id) => names.get(id) ?? ""}
        animatedIndex={animatedIndex}
        animatedPosition={animatedPosition}
        onPeek={onPeek}
        onDetent={onDetent}
        onDismiss={dismiss}
        onClosed={sheetClosed}
        onPlace={(id) => select({ kind: "place", id })}
        onTrafficConfirmed={(update) => {
          const open = current.current;
          if (
            update.state === "cleared" &&
            open?.kind === "traffic" &&
            open.id === update.id
          )
            select(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  overlay: { position: "absolute", top: 0, left: 0, right: 0, gap: space.xs },
  topVeil: { position: "absolute", top: 0, left: 0, right: 0 },
  // 12 under the search row: the overlay's own gap (4) and this.
  banner: { paddingHorizontal: space.gutter, paddingTop: space.sm },
  filters: {
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.gutter,
    paddingTop: space.xs,
    paddingBottom: space.sm,
  },
  savedCopy: { marginHorizontal: space.gutter },
  locate: { position: "absolute", top: 0 },
});

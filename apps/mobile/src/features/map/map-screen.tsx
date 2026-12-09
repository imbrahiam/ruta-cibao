import BottomSheet, { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import { PROVINCE_BOUNDS } from "@ruta/shared/geo";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Location from "expo-location";
import { useIsFocused } from "expo-router";
import {
  Box,
  Footprints,
  Locate,
  LocateFixed,
  Map as MapIcon,
  X,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, Platform, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { isNetworkError } from "@/features/offline/fallback";
import { SavedCopyNotice } from "@/features/offline/saved-copy-notice";
import { placeDetailOptions } from "@/features/places/place-data";
import { PlacePanel } from "@/features/places/place-panel";
import { useHiddenTargets } from "@/features/safety/hidden-targets";
import { orpc } from "@/lib/api";
import { BrandHeader, HeaderFilters } from "@/ui/brand-header";
import { ErrorStateView, Skeleton } from "@/ui/states";
import { IconButton } from "@/ui/surfaces";
import { Chip } from "@/ui/tags";
import { PIN_TONES, radius, space, TOUCH, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";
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
import { setMapThreeD, useMapThreeD } from "./map-prefs";
import { MapSearchBar } from "./map-search-bar";
import {
  type MapSelection,
  ProvinceMap,
  type ProvinceMapHandle,
} from "./province-map";
import { RoutePanel, useTrailStops } from "./route-panel";
import { TrafficSummary } from "./traffic-summary";

const EMPTY = [] as const;

export function MapScreen() {
  const t = useTranslations();
  const { colors, scheme } = useTheme();
  const { bottom, left, right } = useSafeAreaInsets();
  const focused = useIsFocused();
  const toast = useToast();
  const client = useQueryClient();
  const hidden = useHiddenTargets();
  const map = useRef<ProvinceMapHandle>(null);
  const threeD = useMapThreeD();
  const { request, consume } = useMapFocus();
  const handledRequest = useRef<typeof request>(null);
  const [viewport, setViewport] = useState<Viewport | null>(null);
  const [header, setHeader] = useState(0);
  const [height, setHeight] = useState(0);
  const [selection, setSelection] = useState<MapSelection | null>(null);
  const [linkedPlace, setLinkedPlace] = useState<PlaceFeature | null>(null);
  const [linkedRoute, setLinkedRoute] = useState<EcoRoute | null>(null);
  const [linkedTrafficId, setLinkedTrafficId] = useState<string | null>(null);
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [routesOnly, setRoutesOnly] = useState(false);
  const [allowed, setAllowed] = useState(false);
  const [following, setFollowing] = useState(false);
  const locating = useRef(false);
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
        (linkedPlace?.properties.id === selection.id &&
        !hidden.places.has(linkedPlace.properties.slug)
          ? linkedPlace
          : null))
      : null;
  const route =
    selection?.kind === "route"
      ? (allRoutes.find((item) => item.id === selection.id) ??
        (linkedRoute?.id === selection.id && !hidden.routes.has(linkedRoute.id)
          ? linkedRoute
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

  const visiblePlaces = useMemo(() => {
    const visible = categoryIds.length
      ? allPlaces.filter((item) =>
          categoryIds.includes(item.properties.category),
        )
      : allPlaces;
    return place && !visible.includes(place) ? [...visible, place] : visible;
  }, [allPlaces, categoryIds, place]);
  const visibleTraffic = useMemo(
    () =>
      report && !allTraffic.includes(report)
        ? [...allTraffic, report]
        : allTraffic,
    [allTraffic, report],
  );
  const visibleRoutes = !categoryIds.length || routesOnly ? allRoutes : EMPTY;

  // Native tabs already inset the Android screen and expose the iOS bar
  // through the safe area, including when the bar is on the side.
  const bottomInset = Platform.OS === "ios" ? bottom : 0;
  const trafficHeight = report
    ? 180 + Math.min(4, Math.ceil((report.description?.length ?? 0) / 40)) * 22
    : 0;
  const restingHeight = Math.max(
    0,
    Math.min(
      place
        ? place.properties.name.length > 20
          ? 424
          : 392
        : route
          ? 360
          : trafficHeight,
      (height - header - bottomInset) * 0.75,
    ),
  );
  const sheetHeight = restingHeight + bottomInset;
  const controlsBottom = sheetHeight + space.sm;
  const controlsFit = header + 2 * TOUCH + space.sm <= height - controlsBottom;
  const snapPoints = useMemo(() => [sheetHeight, "100%"], [sheetHeight]);
  const clearSelection = useCallback(() => {
    requestVersion.current += 1;
    setSelection(null);
    setLinkedPlace(null);
    setLinkedRoute(null);
    setLinkedTrafficId(null);
  }, []);

  const select = useCallback(
    (next: MapSelection | null) => {
      interacted.current = true;
      setFollowing(false);
      requestVersion.current += 1;
      if (!next) {
        clearSelection();
        if (selection?.kind === "route" && routesOnly) {
          map.current?.frame(
            allRoutes.flatMap((item) => item.path.slice(0, 1)),
          );
        }
        return;
      }
      setSelection(next);
    },
    [allRoutes, clearSelection, routesOnly, selection?.kind],
  );

  // The query's hidden-target filter also invalidates an already-open sheet.
  useEffect(() => {
    if (selection && !place && !route && !report) clearSelection();
  }, [selection, place, route, report, clearSelection]);

  const lastCameraSelection = useRef<MapSelection | null>(null);
  useEffect(() => {
    if (!focused || lastCameraSelection.current === selection) return;
    lastCameraSelection.current = selection;
    if (place) map.current?.focus(placePoint(place), { bottom: sheetHeight });
    if (route) map.current?.frame(route.path, { bottom: sheetHeight });
    if (report) map.current?.focus(report, { bottom: sheetHeight });
  }, [focused, selection, place, route, report, sheetHeight]);

  useEffect(() => {
    if (!focused || !selection) return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      select(null);
      return true;
    });
    return () => back.remove();
  }, [focused, selection, select]);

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

    const open = async () => {
      switch (request.kind) {
        case "category":
          return;
        case "routes": {
          const items = allRoutes.length
            ? allRoutes
            : ((await routes.refetch()).data ?? EMPTY);
          if (isCurrent())
            map.current?.frame(items.flatMap((item) => item.path.slice(0, 1)));
          return;
        }
        case "place": {
          const known = allPlaces.find(
            ({ properties }) =>
              properties.slug === request.ref || properties.id === request.ref,
          );
          if (known) {
            setSelection({ kind: "place", id: known.properties.id });
            return;
          }
          if (hidden.places.has(request.ref)) throw new Error("Hidden place");
          const detail = await client.fetchQuery(
            placeDetailOptions(request.ref),
          );
          if (!isCurrent()) return;
          setLinkedPlace(placeFeatureFromDetail(detail));
          setSelection({ kind: "place", id: detail.id });
          return;
        }
        case "route": {
          const known = allRoutes.find((item) => item.id === request.ref);
          if (known) {
            setSelection({ kind: "route", id: known.id });
            return;
          }
          if (hidden.routes.has(request.ref)) throw new Error("Hidden route");
          const item = await client.fetchQuery(routeDetailOptions(request.ref));
          if (item.status !== "published" || item.path.length < 2)
            throw new Error("Unavailable route");
          if (!isCurrent()) return;
          setLinkedRoute(item);
          setSelection({ kind: "route", id: item.id });
          return;
        }
        case "traffic": {
          const known = allTraffic.find((item) => item.id === request.ref);
          if (known) {
            setSelection({ kind: "traffic", id: known.id });
            return;
          }
          if (hidden.traffic.has(request.ref)) throw new Error("Hidden report");
          const item = await client.fetchQuery({
            ...orpc.traffic.detail.queryOptions({ input: { id: request.ref } }),
            networkMode: "always",
            retry: false,
          });
          if (item?.state !== "active") throw new Error("Inactive report");
          if (!isCurrent()) return;
          setLinkedTrafficId(item.id);
          setSelection({ kind: "traffic", id: item.id });
        }
      }
    };

    void open().catch(() => {
      if (!isCurrent()) return;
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
    client,
    allPlaces,
    allRoutes,
    allTraffic,
    hidden,
    routes,
    t,
    toast,
  ]);

  useEffect(() => {
    let active = true;
    async function start() {
      const permission = await Location.getForegroundPermissionsAsync();
      if (!active || !permission.granted) return;
      setAllowed(true);
      const position = await Location.getLastKnownPositionAsync();
      if (!active || interacted.current || !position) return;
      const { latitude: lat, longitude: lng } = position.coords;
      const [west, south, east, north] = PROVINCE_BOUNDS;
      if (west <= lng && lng <= east && south <= lat && lat <= north) {
        map.current?.focus({ lat, lng }, { animated: false, zoom: 15 });
      }
    }
    void start().catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!focused || !following) return;
    let active = true;
    let watch: Location.LocationSubscription | undefined;
    void Location.watchPositionAsync(
      { accuracy: Location.Accuracy.Balanced, distanceInterval: 12 },
      ({ coords }) => {
        if (active)
          map.current?.locate({ lat: coords.latitude, lng: coords.longitude });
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
    const version = ++requestVersion.current;
    interacted.current = true;
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      setAllowed(permission.granted);
      if (!permission.granted) {
        toast.show({
          title: t("map.locationDenied"),
          body: t("map.locationDeniedBody"),
        });
        return;
      }
      const { coords } =
        (await Location.getLastKnownPositionAsync({ maxAge: 120_000 })) ??
        (await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        }));
      if (version !== requestVersion.current) return;
      clearSelection();
      setFollowing(true);
      map.current?.locate({ lat: coords.latitude, lng: coords.longitude });
    } catch {
      toast.show({ title: t("map.locationFailed"), tone: "error" });
    } finally {
      locating.current = false;
    }
  };

  const toggleRoutes = () => {
    interacted.current = true;
    setRoutesOnly(!routesOnly);
    if (!routesOnly)
      map.current?.frame(allRoutes.flatMap((item) => item.path.slice(0, 1)));
  };

  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background }]}
      onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
    >
      <ProvinceMap
        ref={map}
        scheme={scheme}
        threeD={threeD}
        showUserLocation={allowed}
        padding={{ top: header, bottom: bottomInset }}
        places={visiblePlaces}
        routes={visibleRoutes}
        traffic={visibleTraffic}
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
        }}
      />
      {places.isError && !places.data && !selection ? (
        <View
          style={[
            styles.failure,
            {
              top: header,
              bottom: bottomInset,
              backgroundColor: colors.background,
            },
          ]}
        >
          <ErrorStateView
            offline={isNetworkError(places.error)}
            onRetry={() => void places.refetch()}
          />
        </View>
      ) : null}
      <View
        pointerEvents="box-none"
        onLayout={(event) => setHeader(event.nativeEvent.layout.height)}
      >
        <BrandHeader
          title={t("tabs.map")}
          accessory={
            <>
              <MapSearchBar />
              {selection ? null : (
                <HeaderFilters>
                  {categoryIds.length || routesOnly ? (
                    <IconButton
                      icon={X}
                      label={t("map.clearFilters")}
                      onPress={() => {
                        setCategoryIds([]);
                        setRoutesOnly(false);
                      }}
                      variant="onBrand"
                    />
                  ) : null}
                  {allRoutes.length ? (
                    <Chip
                      label={t("map.routes")}
                      icon={Footprints}
                      iconColor={PIN_TONES.trail}
                      onBrand
                      selected={routesOnly}
                      onPress={toggleRoutes}
                    />
                  ) : null}
                  {places.isPending && !categories.length
                    ? [0, 1, 2].map((key) => (
                        <Skeleton
                          key={key}
                          width={92}
                          height={34}
                          rounded={radius.pill}
                        />
                      ))
                    : categories.map((category) => (
                        <Chip
                          key={category.id}
                          label={category.name}
                          category={category}
                          onBrand
                          selected={categoryIds.includes(category.id)}
                          onPress={() =>
                            setCategoryIds((ids) =>
                              ids.includes(category.id)
                                ? ids.filter((id) => id !== category.id)
                                : [...ids, category.id],
                            )
                          }
                        />
                      ))}
                </HeaderFilters>
              )}
            </>
          }
        />
        {selection ? null : (
          <SavedCopyNotice
            date={places.data?.savedCopyAt}
            style={[styles.savedCopy, { backgroundColor: colors.background }]}
          />
        )}
      </View>
      <View
        style={[
          styles.controls,
          {
            bottom: controlsBottom,
            right: right + space.md,
            display: controlsFit ? "flex" : "none",
          },
        ]}
      >
        <IconButton
          icon={threeD ? MapIcon : Box}
          label={t(threeD ? "map.view2d" : "map.view3d")}
          onPress={() => setMapThreeD(!threeD)}
          variant="glass"
          haptic="selection"
        />
        <IconButton
          icon={following ? LocateFixed : Locate}
          label={t("map.locate")}
          selected={following}
          onPress={() => void locate()}
          variant="glass"
        />
      </View>
      {selection && restingHeight > 0 && (place || route || report) ? (
        <BottomSheet
          key={selection.kind + selection.id}
          index={0}
          snapPoints={snapPoints}
          topInset={header}
          accessible={false}
          enableDynamicSizing={false}
          enablePanDownToClose
          onClose={() => select(null)}
          backgroundStyle={{
            backgroundColor: colors.background,
            borderRadius: radius.panel,
          }}
          handleIndicatorStyle={{ backgroundColor: colors.textTertiary }}
        >
          <BottomSheetScrollView
            contentContainerStyle={[
              styles.panel,
              {
                paddingLeft: left + space.md,
                paddingRight: right + space.md,
                paddingBottom: bottomInset + space.xl,
              },
            ]}
            keyboardShouldPersistTaps="handled"
          >
            {place ? (
              <PlacePanel
                feature={place}
                municipality={names.get(place.properties.municipality) ?? ""}
                onClose={() => select(null)}
              />
            ) : null}
            {route ? (
              <RoutePanel
                route={route}
                stops={stops}
                onClose={() => select(null)}
                onPlace={(id) => select({ kind: "place", id })}
              />
            ) : null}
            {report ? (
              <TrafficSummary
                report={report}
                onClose={() => select(null)}
                onConfirmed={(update) => {
                  if (update.state === "cleared") {
                    setLinkedTrafficId((id) => (id === update.id ? null : id));
                    setSelection((current) =>
                      current?.kind === "traffic" && current.id === update.id
                        ? null
                        : current,
                    );
                  }
                }}
              />
            ) : null}
          </BottomSheetScrollView>
        </BottomSheet>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  savedCopy: { paddingHorizontal: space.md, paddingVertical: space.xs },
  controls: { position: "absolute", gap: space.sm },
  failure: { position: "absolute", start: 0, end: 0, justifyContent: "center" },
  panel: {
    paddingTop: space.xs,
  },
});

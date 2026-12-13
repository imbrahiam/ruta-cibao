import { ORPCError } from "@orpc/client";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useRef } from "react";
import {
  Platform,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import MapView from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { openRouteOnMap } from "@/features/discover/open-on-map";
import { basemapProps } from "@/features/map/basemap";
import { fitPath } from "@/features/map/camera";
import { routeDetailOptions, usePlaceCollection } from "@/features/map/data";
import { focusOnMap } from "@/features/map/focus";
import { regionAt } from "@/features/map/geometry";
import { RouteMapOverlay } from "@/features/map/markers";
import { RouteContent, useTrailStops } from "@/features/map/route-panel";
import { useShareTarget } from "@/features/map/use-share-target";
import { SavedCopyNotice } from "@/features/offline/saved-copy-notice";
import { RouteActions } from "@/features/places/place-sections";
import { ContentHeaderMenu, ContentMenu } from "@/features/safety/content-menu";
import {
  DETAIL_HEADER_ROW,
  DetailChrome,
  leaveDetail,
} from "@/ui/detail-chrome";
import { useScrollEdge } from "@/ui/scroll-edge";
import { ErrorStateView, Skeleton, StateView } from "@/ui/states";
import { NavButton } from "@/ui/surfaces";
import { radius, space, useTheme } from "@/ui/theme";

/** The map's height below the status bar; it also runs up under it. */
const MAP_HEIGHT = 260;
/** Air around the route in the strip: under the header row, at the sides and the bottom. */
const TRACE_TOP = 16;
const TRACE_SIDE = 48;
const TRACE_BOTTOM = 24;
const NO_PLACES = [] as const;

export default function RouteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTranslations();
  const shareTarget = useShareTarget();
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const map = useRef<MapView>(null);
  const places = usePlaceCollection();
  const query = useQuery(routeDetailOptions(id));
  const route = query.data;
  const stops = useTrailStops(
    route ?? null,
    places.data?.features ?? NO_PLACES,
  );
  const start = route?.path[0];
  const onPlace = (placeId: string) => {
    focusOnMap("place", placeId);
    router.dismissTo("/");
  };

  // The band takes the status bar once the map has scrolled away.
  const edge = useScrollEdge(MAP_HEIGHT - DETAIL_HEADER_ROW);
  const published =
    route?.status === "published" && start && route.path.length > 1;
  // Only a route that is gone reads as missing; any other failure says so.
  const failed =
    query.isError &&
    !(query.error instanceof ORPCError && query.error.code === "NOT_FOUND");

  const mapHeight = MAP_HEIGHT + insets.top;
  const mapWidth = width - insets.left - insets.right;
  const share =
    route?.status === "published"
      ? shareTarget(route.name, { kind: "route", ref: route.id })
      : null;
  const target =
    route?.status === "published"
      ? ({ kind: "route", ref: route.id } as const)
      : undefined;

  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      {Platform.OS === "ios" && target ? (
        <ContentHeaderMenu target={target} onHidden={() => leaveDetail("/")} />
      ) : null}
      {query.isPending ? (
        <View style={styles.screen}>
          <Skeleton height={mapHeight} rounded={0} />
          <View style={styles.content}>
            <Skeleton height={60} rounded={radius.option} />
            <Skeleton width="70%" height={28} />
            <Skeleton height={80} rounded={radius.card} />
          </View>
        </View>
      ) : !published ? (
        <View style={[styles.empty, { paddingTop: insets.top }]}>
          {failed ? (
            <ErrorStateView
              error={query.error}
              onRetry={() => void query.refetch()}
            />
          ) : (
            <StateView
              icon="trail"
              title={t("routes.missing")}
              action={{
                label: t("common.retry"),
                onPress: () => void query.refetch(),
              }}
            />
          )}
        </View>
      ) : (
        <ScrollView
          contentInsetAdjustmentBehavior="never"
          scrollEventThrottle={16}
          onScroll={edge.onScroll}
          contentContainerStyle={{
            paddingLeft: insets.left,
            paddingRight: insets.right,
            paddingBottom: insets.bottom + space.xl,
          }}
        >
          <View style={[styles.map, { height: mapHeight }]}>
            <MapView
              ref={map}
              style={StyleSheet.absoluteFill}
              {...basemapProps(scheme)}
              initialRegion={regionAt(
                [start.lng, start.lat],
                13,
                mapWidth,
                mapHeight,
              )}
              showsCompass={false}
              showsBuildings
              showsIndoors={false}
              toolbarEnabled={false}
              pitchEnabled={false}
              rotateEnabled={false}
              moveOnMarkerPress={false}
              onMapReady={() => {
                if (!map.current) return;
                // The same band maths as the main map, aimed with the
                // measured anchor: clear of the status bar and the header.
                void fitPath(map.current, {
                  path: route.path,
                  size: { width: mapWidth, height: mapHeight },
                  edges: {
                    top: insets.top + DETAIL_HEADER_ROW + TRACE_TOP,
                    bottom: TRACE_BOTTOM,
                    left: TRACE_SIDE,
                    right: TRACE_SIDE,
                  },
                });
              }}
            >
              <RouteMapOverlay
                path={route.path}
                stops={stops}
                onPlace={onPlace}
              />
            </MapView>
          </View>
          <View style={styles.content}>
            <SavedCopyNotice date={route.savedCopyAt} />
            <RouteContent
              route={route}
              stops={stops}
              onPlace={onPlace}
              actions={
                share ? (
                  <RouteActions
                    start={start}
                    name={route.name}
                    onShare={share.onPress}
                    onMap={() => openRouteOnMap(route.id)}
                  />
                ) : null
              }
            />
          </View>
        </ScrollView>
      )}
      <DetailChrome
        title={route?.name ?? ""}
        scrolled={edge.scrolled}
        fallback="/"
      />
      {Platform.OS === "android" ? (
        <View
          pointerEvents="box-none"
          style={[
            styles.discs,
            {
              top: insets.top + space.xs,
              left: insets.left + space.md,
              right: insets.right + space.md,
            },
          ]}
        >
          <NavButton
            icon="chevronLeft"
            label={t("common.back")}
            onPress={() => leaveDetail("/")}
          />
          {target ? (
            <ContentMenu
              target={target}
              onHidden={() => leaveDetail("/")}
              variant="glass"
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  discs: {
    position: "absolute",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  empty: { flex: 1, justifyContent: "center" },
  content: { padding: space.gutter, gap: space.md },
  map: { overflow: "hidden" },
});

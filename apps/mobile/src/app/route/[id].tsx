import { useQuery } from "@tanstack/react-query";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { ChevronLeft, Footprints } from "lucide-react-native";
import { useRef } from "react";
import {
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import MapView from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { basemapProps } from "@/features/map/basemap";
import { routeDetailOptions, usePlaceCollection } from "@/features/map/data";
import { ExternalDirectionsButton } from "@/features/map/external-directions";
import { focusOnMap } from "@/features/map/focus";
import { lineCoordinates, regionAt } from "@/features/map/geometry";
import { RouteMapOverlay } from "@/features/map/markers";
import { RouteContent, useTrailStops } from "@/features/map/route-panel";
import { useShareTarget } from "@/features/map/use-share-target";
import { isNetworkError } from "@/features/offline/fallback";
import { SavedCopyNotice } from "@/features/offline/saved-copy-notice";
import { ContentMenu } from "@/features/safety/content-menu";
import { ACTION_BAR_SPACE, ActionBar } from "@/ui/button";
import { ErrorStateView, Skeleton, StateView } from "@/ui/states";
import { IconButton } from "@/ui/surfaces";
import { radius, space, useTheme } from "@/ui/theme";

const MAP_HEIGHT = 260;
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

  const published =
    route?.status === "published" && start && route.path.length > 1;

  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View
        style={[
          styles.bar,
          {
            paddingTop: insets.top + space.xs,
            paddingLeft: insets.left + space.md,
            paddingRight: insets.right + space.md,
          },
        ]}
      >
        <IconButton
          icon={ChevronLeft}
          label={t("common.back")}
          onPress={() => router.back()}
          variant="glass"
        />
        <View style={styles.spacer} />
        {route?.status === "published" ? (
          <>
            <IconButton
              {...shareTarget(route.name, { kind: "route", ref: route.id })}
            />
            <ContentMenu
              target={{ kind: "route", ref: route.id }}
              onHidden={() => router.back()}
              variant="glass"
            />
          </>
        ) : null}
      </View>
      {query.isPending ? (
        <View style={styles.screen}>
          <Skeleton height={MAP_HEIGHT} rounded={0} />
          <View style={styles.content}>
            <Skeleton width="70%" height={28} />
            <Skeleton height={80} rounded={radius.card} />
          </View>
        </View>
      ) : !published ? (
        <View style={styles.empty}>
          {isNetworkError(query.error) ? (
            <ErrorStateView offline onRetry={() => void query.refetch()} />
          ) : (
            <StateView
              icon={Footprints}
              title={t("routes.missing")}
              action={{
                label: t("common.retry"),
                onPress: () => void query.refetch(),
              }}
            />
          )}
        </View>
      ) : (
        <>
          <ScrollView
            contentContainerStyle={[
              {
                paddingLeft: insets.left,
                paddingRight: insets.right,
                paddingBottom: insets.bottom + ACTION_BAR_SPACE,
              },
            ]}
          >
            <View style={styles.map}>
              <MapView
                ref={map}
                style={StyleSheet.absoluteFill}
                {...basemapProps(scheme)}
                initialRegion={regionAt(
                  [start.lng, start.lat],
                  13,
                  width - insets.left - insets.right,
                  MAP_HEIGHT,
                )}
                showsCompass={false}
                showsBuildings
                showsIndoors={false}
                toolbarEnabled={false}
                pitchEnabled={false}
                rotateEnabled={false}
                loadingEnabled
                loadingBackgroundColor={colors.page}
                moveOnMarkerPress={false}
                onMapReady={() =>
                  map.current?.fitToCoordinates(lineCoordinates(route.path), {
                    edgePadding: { top: 32, bottom: 32, left: 32, right: 32 },
                    animated: false,
                  })
                }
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
              <RouteContent route={route} stops={stops} onPlace={onPlace} />
            </View>
          </ScrollView>
          <ActionBar>
            <ExternalDirectionsButton
              point={start}
              name={route.name}
              label={t("routes.toStart")}
            />
          </ActionBar>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingBottom: space.sm,
  },
  spacer: { flex: 1 },
  empty: { flex: 1, justifyContent: "center" },
  content: { padding: space.gutter, gap: space.md },
  map: { height: MAP_HEIGHT, overflow: "hidden" },
});

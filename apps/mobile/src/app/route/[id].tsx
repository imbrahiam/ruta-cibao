import { useQuery } from "@tanstack/react-query";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { ChevronLeft, Footprints, Share2 } from "lucide-react-native";
import { useRef } from "react";
import {
  ScrollView,
  Share,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import MapView, { Polyline } from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { basemapProps } from "@/features/map/basemap";
import { routeDetailOptions, usePlaceCollection } from "@/features/map/data";
import { ExternalDirectionsButton } from "@/features/map/external-directions";
import { focusOnMap } from "@/features/map/focus";
import { lineCoordinates, regionAt } from "@/features/map/geometry";
import { StopMapPin } from "@/features/map/markers";
import {
  RouteFacts,
  RouteNotes,
  RouteServices,
  StopHeading,
  StopTimeline,
  useTrailStops,
} from "@/features/map/route-panel";
import { ViewMarker } from "@/features/map/view-marker";
import { SavedCopyNotice } from "@/features/offline/saved-copy-notice";
import { ContentMenu } from "@/features/safety/content-menu";
import { shareUrl } from "@/lib/share";
import { Facts, townFact } from "@/ui/facts";
import { EmptyState, Skeleton } from "@/ui/states";
import { IconButton } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { PIN_TONES, radius, space, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";

const MAP_HEIGHT = 260;
const NO_PLACES = [] as const;

export default function RouteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTranslations();
  const toast = useToast();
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

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={[styles.bar, { paddingTop: insets.top + space.xs }]}>
        <IconButton
          icon={ChevronLeft}
          label={t("common.back")}
          onPress={() => router.back()}
          variant="glass"
        />
        <Text variant="headline" style={styles.title} numberOfLines={1}>
          {t("routes.seeRoute")}
        </Text>
        {route?.status === "published" ? (
          <>
            <IconButton
              icon={Share2}
              label={t("common.share")}
              onPress={() => {
                void Share.share({
                  title: route.name,
                  message: `${route.name}\n${shareUrl({ kind: "route", ref: route.id })}`,
                }).catch(() =>
                  toast.show({ title: t("common.errorTitle"), tone: "error" }),
                );
              }}
            />
            <ContentMenu
              target={{ kind: "route", ref: route.id }}
              onHidden={() => router.back()}
            />
          </>
        ) : null}
      </View>
      {query.isPending ? (
        <View style={styles.content}>
          <Skeleton height={MAP_HEIGHT} rounded={radius.card} />
          <Skeleton width="70%" height={28} />
          <Skeleton height={80} rounded={radius.card} />
        </View>
      ) : route?.status !== "published" || !start || route.path.length < 2 ? (
        <View style={styles.empty}>
          <EmptyState
            icon={Footprints}
            tone="danger"
            title={t("routes.missing")}
            action={{
              label: t("common.retry"),
              onPress: () => void query.refetch(),
            }}
          />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: insets.bottom + space.xl },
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
                width,
                MAP_HEIGHT,
              )}
              showsCompass={false}
              showsBuildings
              showsIndoors={false}
              toolbarEnabled={false}
              pitchEnabled={false}
              rotateEnabled={false}
              loadingEnabled
              loadingBackgroundColor={colors.background}
              moveOnMarkerPress={false}
              onMapReady={() =>
                map.current?.fitToCoordinates(lineCoordinates(route.path), {
                  edgePadding: { top: 32, bottom: 32, left: 32, right: 32 },
                  animated: false,
                })
              }
            >
              <Polyline
                coordinates={lineCoordinates(route.path)}
                strokeColor={PIN_TONES.trail}
                strokeWidth={5}
                lineCap="round"
                lineJoin="round"
              />
              {stops.map((stop, index) => (
                <ViewMarker
                  key={stop.id}
                  coordinate={{ latitude: stop.lat, longitude: stop.lng }}
                  anchor={{ x: 0.5, y: 0.5 }}
                  tappable={stop.kind === "place"}
                  accessibilityLabel={
                    stop.name ??
                    t(stop.kind === "start" ? "routes.start" : "routes.end")
                  }
                  onPress={() => {
                    if (stop.kind === "place" && stop.placeId)
                      onPlace(stop.placeId);
                  }}
                >
                  <StopMapPin stop={stop} index={index} />
                </ViewMarker>
              ))}
            </MapView>
          </View>
          <SavedCopyNotice date={route.savedCopyAt} />
          <View style={styles.name}>
            <Text variant="title1" accessibilityRole="header">
              {route.name}
            </Text>
            <Facts
              facts={[
                { text: route.categoryName },
                townFact(route.municipalityName),
              ]}
            />
          </View>
          <RouteFacts route={route} />
          <ExternalDirectionsButton
            point={start}
            name={route.name}
            label={t("routes.toStart")}
          />
          {stops.length ? (
            <View style={styles.name}>
              <StopHeading count={stops.length - 2} />
              <StopTimeline stops={stops} onPlace={onPlace} />
            </View>
          ) : null}
          <RouteServices route={route} />
          <RouteNotes route={route} />
        </ScrollView>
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
    paddingHorizontal: space.md,
    paddingBottom: space.sm,
  },
  title: { flex: 1 },
  empty: { flex: 1, justifyContent: "center" },
  content: { paddingHorizontal: space.md, gap: space.md },
  map: { height: MAP_HEIGHT, borderRadius: radius.card, overflow: "hidden" },
  name: { gap: space.sm },
});

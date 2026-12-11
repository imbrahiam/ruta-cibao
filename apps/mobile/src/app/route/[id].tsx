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
import { focusOnMap } from "@/features/map/focus";
import { lineCoordinates, regionAt } from "@/features/map/geometry";
import { RouteMapOverlay } from "@/features/map/markers";
import { RouteContent, useTrailStops } from "@/features/map/route-panel";
import { useShareTarget } from "@/features/map/use-share-target";
import { SavedCopyNotice } from "@/features/offline/saved-copy-notice";
import { ContentMenu } from "@/features/safety/content-menu";
import { EmptyState, Skeleton } from "@/ui/states";
import { IconButton } from "@/ui/surfaces";
import { Text } from "@/ui/text";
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
              {...shareTarget(route.name, { kind: "route", ref: route.id })}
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
              <RouteMapOverlay
                path={route.path}
                stops={stops}
                onPlace={onPlace}
              />
            </MapView>
          </View>
          <SavedCopyNotice date={route.savedCopyAt} />
          <RouteContent route={route} stops={stops} onPlace={onPlace} />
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
});

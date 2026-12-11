import { Image } from "expo-image";
import { StatusBar } from "expo-status-bar";
import { type ReactElement, useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { API_ORIGIN } from "@/lib/config";
import { Icon } from "./icon";
import { PressableScale } from "./pressable";
import { Text } from "./text";

const MAX_SCALE = 5;
const DOUBLE_TAP_SCALE = 2.5;
/** A drag down further than this at 1x lets the viewer go. */
const LEAVE_PULL = 110;

const clamp = (value: number, low: number, high: number) =>
  Math.min(Math.max(value, low), high);

function Zoomable({
  uri,
  width,
  height,
  onZoomed,
  onLeave,
}: {
  uri: string;
  width: number;
  height: number;
  onZoomed: (zoomed: boolean) => void;
  onLeave: () => void;
}) {
  const reduced = useReducedMotion();
  const [zoomed, setZoomed] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">(
    "loading",
  );
  const scale = useSharedValue(1);
  const settled = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const restX = useSharedValue(0);
  const restY = useSharedValue(0);
  const pull = useSharedValue(0);

  const move = useCallback(
    (to: number) => withTiming(to, { duration: reduced ? 0 : 280 }),
    [reduced],
  );

  const setZoom = useCallback(
    (next: boolean) => {
      setZoomed(next);
      onZoomed(next);
    },
    [onZoomed],
  );

  const reset = useCallback(() => {
    scale.value = move(1);
    settled.value = 1;
    x.value = move(0);
    y.value = move(0);
    restX.value = 0;
    restY.value = 0;
    setZoom(false);
  }, [move, restX, restY, scale, setZoom, settled, x, y]);

  const limit = useCallback(
    (axis: "x" | "y", value: number) => {
      const room = ((axis === "x" ? width : height) * (scale.value - 1)) / 2;
      return clamp(value, -room, room);
    },
    [height, scale, width],
  );

  const pinch = usePinchGesture({
    runOnJS: true,
    onUpdate: (event) => {
      scale.value = clamp(settled.value * event.scale, 1, MAX_SCALE);
    },
    onDeactivate: () => {
      settled.value = scale.value;
      if (scale.value <= 1.01) reset();
      else setZoom(true);
    },
  });

  // Zoomed in, a drag moves the photo.
  const drag = usePanGesture({
    runOnJS: true,
    enabled: zoomed,
    minDistance: 6,
    onUpdate: (event) => {
      x.value = limit("x", restX.value + event.translationX);
      y.value = limit("y", restY.value + event.translationY);
    },
    onDeactivate: () => {
      restX.value = x.value;
      restY.value = y.value;
    },
  });

  // At rest, a drag down pulls the viewer away; a sideways one is left to the pager.
  const dismiss = usePanGesture({
    runOnJS: true,
    enabled: !zoomed,
    activeOffsetY: [-12, 12],
    failOffsetX: [-14, 14],
    onUpdate: (event) => {
      pull.value = Math.max(event.translationY, 0);
    },
    onDeactivate: () => {
      if (pull.value > LEAVE_PULL) onLeave();
      else pull.value = move(0);
    },
  });

  const doubleTap = useTapGesture({
    runOnJS: true,
    numberOfTaps: 2,
    onActivate: () => {
      if (settled.value > 1) {
        reset();
        return;
      }
      settled.value = DOUBLE_TAP_SCALE;
      scale.value = move(DOUBLE_TAP_SCALE);
      setZoom(true);
    },
  });

  const gesture = useSimultaneousGestures(pinch, drag, dismiss, doubleTap);

  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.value },
      { translateY: y.value + (scale.value <= 1 ? pull.value : 0) },
      { scale: scale.value },
    ],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[{ width, height }, styles.center, style]}>
        {status === "failed" ? (
          <Icon name="image" size={40} color="#FFFFFF" weight="regular" />
        ) : (
          <Image
            source={uri}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
            cachePolicy="memory-disk"
            onLoad={() => setStatus("ready")}
            onError={() => setStatus("failed")}
            accessible={false}
          />
        )}
        {status === "loading" ? (
          <ActivityIndicator color="#FFFFFF" style={styles.spinner} />
        ) : null}
      </Animated.View>
    </GestureDetector>
  );
}

type PhotoViewerProps = {
  /** Photo URLs, absolute or relative to the API origin. */
  urls: ReadonlyArray<string>;
  /** The photo to start on. */
  index?: number;
  /** Who to credit for each photo, by position; null where none is due. */
  credits?: ReadonlyArray<string | null>;
  onClose: () => void;
};

/**
 * A full-screen look at an item's photos: a black canvas, swipe between them,
 * pinch to zoom up to 5x, double tap toggles 2.5x, drag when zoomed, drag down
 * past 110 pt at 1x to leave. Page dots when there is more than one; a round
 * close button in the safe area. Mount it when open; `usePhotoViewer` does.
 */
function PhotoViewer({ urls, index = 0, credits, onClose }: PhotoViewerProps) {
  const t = useTranslations("common");
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [page, setPage] = useState(
    Math.min(index, Math.max(urls.length - 1, 0)),
  );
  const [zoomed, setZoomed] = useState(false);

  const onEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    setPage(Math.round(event.nativeEvent.contentOffset.x / width));
  };

  return (
    <Modal
      visible
      animationType="fade"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <StatusBar style="light" hidden />
      <GestureHandlerRootView style={styles.root}>
        <FlatList
          data={urls}
          horizontal
          pagingEnabled
          scrollEnabled={!zoomed}
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={page}
          getItemLayout={(_, at) => ({
            length: width,
            offset: width * at,
            index: at,
          })}
          keyExtractor={(url, at) => `${at}-${url}`}
          onMomentumScrollEnd={onEnd}
          renderItem={({ item }) => (
            <Zoomable
              uri={new URL(item, `${API_ORIGIN}/`).href}
              width={width}
              height={height}
              onZoomed={setZoomed}
              onLeave={onClose}
            />
          )}
        />
        {credits?.[page] ? (
          <View
            pointerEvents="none"
            style={[
              styles.credit,
              { bottom: insets.bottom + (urls.length > 1 ? 40 : 18) },
            ]}
          >
            <Text variant="callout" style={styles.creditText} numberOfLines={2}>
              {credits[page]}
            </Text>
          </View>
        ) : null}
        {urls.length > 1 ? (
          <View
            style={[styles.dots, { bottom: insets.bottom + 18 }]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {urls.map((url, at) => (
              <View
                key={url}
                style={[styles.dot, { opacity: at === page ? 1 : 0.4 }]}
              />
            ))}
          </View>
        ) : null}
        <View style={[styles.close, { top: insets.top + 6 }]}>
          <PressableScale
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t("close")}
            hitSlop={2}
            style={styles.closeDisc}
          >
            <Icon name="close" size={18} color="#FFFFFF" weight="semibold" />
          </PressableScale>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

/**
 * Opens a photo viewer from anywhere: render `viewer` once in the screen, call
 * `open(urls, at)` from a photo's press handler. The tapped photo needs the
 * accessibility label `place.photoOpen`.
 */
export function usePhotoViewer(): {
  open: (
    urls: ReadonlyArray<string>,
    at?: number,
    credits?: ReadonlyArray<string | null>,
  ) => void;
  viewer: ReactElement | null;
} {
  const [shown, setShown] = useState<{
    urls: ReadonlyArray<string>;
    index: number;
    credits?: ReadonlyArray<string | null>;
  } | null>(null);
  const open = useCallback(
    (
      urls: ReadonlyArray<string>,
      at = 0,
      credits?: ReadonlyArray<string | null>,
    ) => setShown({ urls, index: at, credits }),
    [],
  );
  const viewer = shown ? (
    <PhotoViewer
      urls={shown.urls}
      index={shown.index}
      credits={shown.credits}
      onClose={() => setShown(null)}
    />
  ) : null;
  return { open, viewer };
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#000000" },
  center: { alignItems: "center", justifyContent: "center" },
  spinner: StyleSheet.absoluteFill,
  dots: {
    position: "absolute",
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    gap: 7,
  },
  credit: { position: "absolute", left: 16, right: 16, alignItems: "center" },
  creditText: {
    color: "#FFFFFF",
    textAlign: "center",
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    overflow: "hidden",
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#FFFFFF" },
  close: { position: "absolute", right: 16 },
  closeDisc: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0, 0, 0, 0.6)",
  },
});

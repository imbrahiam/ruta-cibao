import BottomSheet, {
  BottomSheetScrollView,
  type BottomSheetScrollViewMethods,
  BottomSheetView,
  useBottomSheetSpringConfigs,
  useBottomSheetTimingConfigs,
} from "@gorhom/bottom-sheet";
import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, {
  FadeIn,
  type SharedValue,
  useReducedMotion,
} from "react-native-reanimated";
import {
  initialWindowMetrics,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { PlacePanel, PlaceSheetHeader } from "@/features/places/place-panel";
import { radius, space, timing, useTheme } from "@/ui/theme";
import type { EcoRoute, PlaceFeature, TrafficReport } from "./data";
import { RouteContent, RouteSheetHeader } from "./route-panel";
import { TrafficSheetHeader, TrafficSummary } from "./traffic-summary";
import type { TrailStop } from "./trail-stops";

export type SheetItem =
  | { kind: "place"; place: PlaceFeature }
  | { kind: "route"; route: EcoRoute; stops: readonly TrailStop[] }
  | { kind: "traffic"; report: TrafficReport };

export function sheetItemKey(item: SheetItem): string {
  return item.kind === "place"
    ? `place:${item.place.properties.id}`
    : item.kind === "route"
      ? `route:${item.route.id}`
      : `traffic:${item.report.id}`;
}

/** How much of the body shows at the resting detent: the panel photo's height. */
const BODY_PEEK = 150;
/** The resting detent never takes more than this share of the window. */
const MAX_PEEK = 0.55;
/** The system grabber. */
const GRABBER = { width: 36, height: 5 } as const;
const GRABBER_ROW = GRABBER.height + 2 * space.sm;

/**
 * The bottom inset of the window itself (the home indicator), not the tab
 * screen's: the tab bar steps aside while the sheet is open, and the sheet
 * must not jump when it does.
 */
export const HOME_INSET = initialWindowMetrics?.insets.bottom ?? 0;

type ContentProps = {
  item: SheetItem;
  municipality: (id: string) => string;
  onClose: () => void;
  onPlace: (id: string) => void;
  onTrafficConfirmed: (report: TrafficReport) => void;
};

function SheetHeaderFor({
  item,
  municipality,
  onClose,
  onTrafficConfirmed,
}: ContentProps) {
  switch (item.kind) {
    case "place":
      return (
        <PlaceSheetHeader
          feature={item.place}
          municipality={municipality(item.place.properties.municipality)}
          onClose={onClose}
        />
      );
    case "route":
      return <RouteSheetHeader route={item.route} onClose={onClose} />;
    case "traffic":
      return (
        <TrafficSheetHeader
          report={item.report}
          onClose={onClose}
          onConfirmed={onTrafficConfirmed}
        />
      );
  }
}

function SheetBodyFor({ item, onClose, onPlace }: ContentProps) {
  switch (item.kind) {
    case "place":
      return <PlacePanel feature={item.place} />;
    case "route":
      return (
        <RouteContent
          route={item.route}
          stops={item.stops}
          onPlace={onPlace}
          preview
        />
      );
    case "traffic":
      return <TrafficSummary report={item.report} onClose={onClose} />;
  }
}

/**
 * The map's one place, route and road-notice sheet. It stays mounted and
 * changes what it holds: a fixed header (grabber, name, tags, the way out and
 * the actions) that never scrolls away, and a body that scrolls under it and
 * cross-fades when the selection changes. It rests at the measured header plus
 * a photo's height, and opens to the top of the screen.
 */
export function MapSheet({
  item: current,
  municipality,
  animatedIndex,
  animatedPosition,
  onPeek,
  onDismiss,
  onPlace,
  onTrafficConfirmed,
}: {
  /** What is selected; keep its identity stable between renders. */
  item: SheetItem | null;
  municipality: (id: string) => string;
  animatedIndex: SharedValue<number>;
  animatedPosition: SharedValue<number>;
  /** The resting detent's height for the item, once its header is measured. */
  onPeek: (key: string, peek: number) => void;
  /** The person closed it (the X, a drag down or Android back). */
  onDismiss: () => void;
  onPlace: (id: string) => void;
  onTrafficConfirmed: (report: TrafficReport) => void;
}) {
  const { colors, scheme } = useTheme();
  const { top, left, right } = useSafeAreaInsets();
  const window = useWindowDimensions();
  const reduced = useReducedMotion();
  const sheet = useRef<BottomSheet>(null);
  const body = useRef<BottomSheetScrollViewMethods>(null);
  const [header, setHeader] = useState(0);
  // What the sheet held keeps showing while it slides away.
  const [held, setHeld] = useState<SheetItem | null>(current);
  if (current && current !== held) setHeld(current);
  const item = current ?? held;
  const key = current ? sheetItemKey(current) : null;

  const peekFor = (headerHeight: number) =>
    Math.min(headerHeight + BODY_PEEK + HOME_INSET, window.height * MAX_PEEK);
  const peek = peekFor(header);
  const snapPoints = useMemo(() => [peek, "100%"], [peek]);
  const spring = useBottomSheetSpringConfigs({
    duration: 350,
    dampingRatio: 0.85,
  });
  const fade = useBottomSheetTimingConfigs({ duration: 200 });

  const closing = useRef(true);
  useEffect(() => {
    if (key) {
      closing.current = false;
      body.current?.scrollTo({ y: 0, animated: false });
      sheet.current?.snapToIndex(0);
    } else if (!closing.current) {
      closing.current = true;
      sheet.current?.close();
    }
  }, [key]);

  const props = item
    ? {
        item,
        municipality,
        onClose: onDismiss,
        onPlace,
        onTrafficConfirmed,
      }
    : null;
  const itemKey = item ? sheetItemKey(item) : "none";
  const entering = reduced ? undefined : FadeIn.duration(timing.fast);

  return (
    <BottomSheet
      ref={sheet}
      index={-1}
      snapPoints={snapPoints}
      enableDynamicSizing={false}
      topInset={top + space.sm}
      enablePanDownToClose
      accessible={false}
      animatedIndex={animatedIndex}
      animatedPosition={animatedPosition}
      animationConfigs={reduced ? fade : spring}
      handleComponent={null}
      onAnimate={(_from, to) => {
        // A drag that ends closed lets go of the selection as the sheet starts down.
        if (to === -1 && !closing.current) {
          closing.current = true;
          onDismiss();
        }
      }}
      onClose={() => setHeld(null)}
      style={
        scheme === "light"
          ? [styles.lip, { shadowColor: colors.shadow }]
          : undefined
      }
      backgroundStyle={[
        styles.background,
        { backgroundColor: colors.background },
        scheme === "dark" && { borderTopWidth: 1, borderColor: colors.line },
      ]}
    >
      <BottomSheetView style={{ paddingLeft: left, paddingRight: right }}>
        <View style={styles.grabberRow}>
          <View
            style={[styles.grabber, { backgroundColor: colors.textDisabled }]}
          />
        </View>
        {props ? (
          <Animated.View
            key={itemKey}
            entering={entering}
            style={styles.header}
            onLayout={(event) => {
              const height = event.nativeEvent.layout.height + GRABBER_ROW;
              setHeader(height);
              if (key) onPeek(key, peekFor(height));
            }}
          >
            <SheetHeaderFor {...props} />
          </Animated.View>
        ) : null}
      </BottomSheetView>
      <BottomSheetScrollView
        ref={body}
        style={styles.scroll}
        contentContainerStyle={{
          paddingLeft: left,
          paddingRight: right,
          paddingBottom: HOME_INSET + space.xl,
        }}
        keyboardShouldPersistTaps="handled"
      >
        {props ? (
          <Animated.View
            key={itemKey}
            entering={entering}
            style={[styles.body, item?.kind !== "place" && styles.gutter]}
          >
            <SheetBodyFor {...props} />
          </Animated.View>
        ) : null}
      </BottomSheetScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  lip: {
    shadowOffset: { width: 0, height: -4 },
    shadowRadius: 24,
    shadowOpacity: 0.1,
  },
  background: {
    borderTopLeftRadius: radius.panel,
    borderTopRightRadius: radius.panel,
    borderCurve: "continuous",
  },
  grabberRow: {
    height: GRABBER_ROW,
    alignItems: "center",
    justifyContent: "center",
  },
  grabber: {
    width: GRABBER.width,
    height: GRABBER.height,
    borderRadius: radius.pill,
  },
  header: { paddingHorizontal: space.gutter, paddingBottom: space.md },
  scroll: { flex: 1 },
  body: { gap: space.md },
  gutter: { paddingHorizontal: space.gutter },
});

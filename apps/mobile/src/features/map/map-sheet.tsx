import BottomSheet, {
  type BottomSheetHandleProps,
  BottomSheetScrollView,
  type BottomSheetScrollViewMethods,
  useBottomSheetSpringConfigs,
  useBottomSheetTimingConfigs,
} from "@gorhom/bottom-sheet";
import { router } from "expo-router";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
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
import { useTranslations } from "use-intl";
import { PlacePanel, PlaceSheetHeader } from "@/features/places/place-panel";
import { ScrollEdge, useScrollEdge } from "@/ui/scroll-edge";
import { useGlass } from "@/ui/surfaces";
import {
  radius,
  sheetLift,
  space,
  timing,
  useLargeText,
  useTheme,
} from "@/ui/theme";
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

/** How much of a route's body shows at the resting detent. */
const ROUTE_LEAD = 150;
/** The resting detent takes up to this share of the window (larger under large text)... */
const MAX_PEEK = 0.55;
const MAX_PEEK_LARGE = 0.75;
/**
 * ...or more when its content needs it (on a small screen it does: the photo
 * pushed "Ver detalles" below the fold), as long as this much map stays
 * under the search row for the pin.
 */
const PEEK_FREE_MAP = 160;
/** The open detent stops here, well below the search row: the place page is the full view. */
const MAX_MEDIUM = 0.62;
/** The open detent always leaves at least this much map under the search row. */
const MEDIUM_FREE_MAP = 200;
/** The sheet's own spring; the camera follows it for as long. */
export const SHEET_MS = 350;
/** A close gorhom drops (it thought the sheet was down) is settled this long after. */
const CLOSE_SETTLE_MS = SHEET_MS + 150;
/** The system grabber. */
const GRABBER = { width: 36, height: 5 } as const;
const GRABBER_ROW = GRABBER.height + 2 * space.sm;

/**
 * The bottom inset of the window itself (the home indicator), not the tab
 * screen's: the tab bar steps aside while the sheet is open, and the sheet
 * must not jump when it does.
 */
export const HOME_INSET = initialWindowMetrics?.insets.bottom ?? 0;
/** Room under the body's last block. */
const BODY_END = HOME_INSET + space.md;

type ContentProps = {
  item: SheetItem;
  municipality: (id: string) => string;
  onClose: () => void;
  onPlace: (id: string) => void;
  onTrafficConfirmed: (report: TrafficReport) => void;
};

type Size = { key: string; header?: number; body?: number; lead?: number };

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

function SheetBodyFor({
  item,
  onPlace,
  onLeadLayout,
}: ContentProps & { onLeadLayout: (height: number) => void }) {
  switch (item.kind) {
    case "place":
      return <PlacePanel feature={item.place} onLeadLayout={onLeadLayout} />;
    case "route":
      return (
        <RouteContent
          route={item.route}
          stops={item.stops}
          onPlace={onPlace}
          onDetails={() =>
            router.push({
              pathname: "/route/[id]",
              params: { id: item.route.id },
            })
          }
          preview
        />
      );
    case "traffic":
      return <TrafficSummary report={item.report} />;
  }
}

type HandleState = {
  props: ContentProps | null;
  itemKey: string;
  scrolled: boolean;
  onHeader: (key: string, height: number) => void;
  onDismiss: () => void;
  /** A screen reader's swipe on the grabber: one detent up (1) or down (-1). */
  onAdjust: (step: 1 | -1) => void;
};

const MapSheetContext = createContext<HandleState | null>(null);

/**
 * The sheet's top edge: a 1 pt line only where glass is off (Reduce
 * Transparency, Increase Contrast), so the slab keeps an edge on a pale map.
 * Plain dark has none: the lifted sheet surface over the darker map is the edge.
 */
function useTopRule() {
  const { colors } = useTheme();
  const glass = useGlass();
  return glass ? null : { borderTopWidth: 1, borderColor: colors.line };
}

/**
 * The sheet's handle is its whole fixed top: the grabber, then the name, tags,
 * the way out and the actions, laid out above the scrolling body and dragging
 * the sheet. A module-level component fed through context, so gorhom never
 * remounts (and re-measures) it on a render. To a screen reader the grabber
 * is an adjustable control: swipe up or down to move between the detents.
 */
function MapSheetHandle(_: BottomSheetHandleProps) {
  const state = useContext(MapSheetContext);
  const t = useTranslations("map");
  const { colors, contrast } = useTheme();
  const { left, right } = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const rule = useTopRule();
  if (!state) return null;
  const { props, itemKey, scrolled, onHeader, onDismiss, onAdjust } = state;
  return (
    <View
      onAccessibilityEscape={onDismiss}
      style={[
        styles.surface,
        { backgroundColor: colors.background },
        rule,
        { paddingLeft: left, paddingRight: right },
      ]}
    >
      <View
        style={styles.grabberRow}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={t("sheetHeight")}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(event) =>
          onAdjust(event.nativeEvent.actionName === "increment" ? 1 : -1)
        }
        testID="map-sheet-handle"
      >
        <View
          style={[
            styles.grabber,
            {
              // Decorative at rest; under Increase Contrast it must still show.
              backgroundColor: contrast
                ? colors.textTertiary
                : colors.textDisabled,
            },
          ]}
        />
      </View>
      {props ? (
        <Animated.View
          key={itemKey}
          entering={reduced ? undefined : FadeIn.duration(timing.fast)}
          style={styles.header}
          onLayout={(event) =>
            onHeader(itemKey, event.nativeEvent.layout.height + GRABBER_ROW)
          }
        >
          <SheetHeaderFor {...props} />
        </Animated.View>
      ) : null}
      <ScrollEdge visible={scrolled} color={colors.background} />
    </View>
  );
}

/**
 * The map's one place, route and road-notice sheet. It stays mounted and
 * changes what it holds: a fixed header (the handle) and a body that scrolls
 * under it and cross-fades when the selection changes. It rests at the header
 * plus the body's first block (a road notice: all of it) and opens to its
 * content, never past the search row; the place and route pages are the full
 * view. It rises when the screen `presented` the item, after the camera move.
 */
export function MapSheet({
  item: current,
  presented,
  searchBottom,
  municipality,
  animatedIndex,
  animatedPosition,
  onPeek,
  onDetent,
  onDismiss,
  onClosed,
  onPlace,
  onTrafficConfirmed,
}: {
  /** What is selected; keep its identity stable between renders. */
  item: SheetItem | null;
  /** The key of the item the sheet may rise for (once the camera has moved). */
  presented: string | null;
  /** The search row's bottom edge: the sheet always stops below it. */
  searchBottom: number;
  municipality: (id: string) => string;
  animatedIndex: SharedValue<number>;
  animatedPosition: SharedValue<number>;
  /** The resting detent's height for the item, once it is measured. */
  onPeek: (key: string, peek: number) => void;
  /**
   * The height of the detent the sheet starts moving to (or, when its
   * detents change, the one it is at or heading for), so the camera can
   * follow it. Only for the presented item: before that the sheet still
   * rests where the last item left it, and presenting snaps it to the peek.
   */
  onDetent: (key: string, height: number) => void;
  /** The person closed it (the X, a drag down, escape or Android back). */
  onDismiss: () => void;
  /** It has finished sliding away. */
  onClosed: () => void;
  onPlace: (id: string) => void;
  onTrafficConfirmed: (report: TrafficReport) => void;
}) {
  const { colors, scheme } = useTheme();
  const rule = useTopRule();
  const { top, left, right } = useSafeAreaInsets();
  const window = useWindowDimensions();
  const large = useLargeText();
  const reduced = useReducedMotion();
  const sheet = useRef<BottomSheet>(null);
  const body = useRef<BottomSheetScrollViewMethods>(null);
  const edge = useScrollEdge();
  // What the sheet held keeps showing while it slides away.
  const [held, setHeld] = useState<SheetItem | null>(current);
  if (current && current !== held) setHeld(current);
  const item = current ?? held;
  const key = current ? sheetItemKey(current) : null;
  const itemKey = item ? sheetItemKey(item) : "none";

  const [size, setSize] = useState<Size>({ key: "" });
  const measure = useCallback(
    (key: string, part: Exclude<keyof Size, "key">, value: number) =>
      setSize((now) => {
        const base: Size = now.key === key ? now : { key };
        const before = base[part];
        return before !== undefined && Math.abs(before - value) < 0.5
          ? now
          : { ...base, [part]: value };
      }),
    [],
  );

  const measured = size.key === itemKey ? size : null;
  const header = measured?.header ?? 0;
  const content = measured?.body ?? 0;
  const lead =
    item?.kind === "route"
      ? ROUTE_LEAD
      : item?.kind === "place"
        ? measured?.lead
        : measured?.body === undefined
          ? undefined
          : measured.body + space.md;
  const ready =
    measured?.header !== undefined &&
    measured.body !== undefined &&
    lead !== undefined;
  // The header, the photo and the way to the page, measured; that may pass
  // the share, never the map the pin needs.
  const peek = Math.max(
    header + HOME_INSET,
    Math.min(
      header + (lead ?? 0) + HOME_INSET,
      Math.max(
        window.height * (large ? MAX_PEEK_LARGE : MAX_PEEK),
        window.height - searchBottom - PEEK_FREE_MAP,
      ),
    ),
  );
  const medium = Math.max(
    peek,
    Math.min(
      header + content + BODY_END,
      window.height * MAX_MEDIUM,
      window.height - searchBottom - space.lg,
      window.height - searchBottom - MEDIUM_FREE_MAP,
    ),
  );
  const single = item?.kind === "traffic" || medium - peek < space.xxl;
  const snapPoints = useMemo(
    () => (single ? [Math.max(peek, 1)] : [peek, medium]),
    [single, peek, medium],
  );
  const spring = useBottomSheetSpringConfigs({
    duration: SHEET_MS,
    dampingRatio: 0.85,
  });
  const fade = useBottomSheetTimingConfigs({ duration: 200 });

  // Told again whenever the presentation starts over (`presented` back to
  // none): the screen forgets the height when a selection is cleared, and the
  // same item chosen again keeps the same key and peek, so nothing else would
  // say it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `presented` re-sends the peek after a reset
  useEffect(() => {
    if (key && ready && itemKey === key) onPeek(key, peek);
  }, [key, itemKey, ready, peek, onPeek, presented]);

  // `closing`: nothing should be up. `at`: the detent the sheet last settled
  // at (-1: closed), as gorhom reports it, not the one last asked for: a snap
  // it drops (layout not ready, already there) never moves it.
  const closing = useRef(true);
  const at = useRef(-1);
  /**
   * The detent it is at or on its way to: a snap's target from the moment it
   * is asked for (gorhom reports the start a frame later).
   */
  const toward = useRef(-1);
  const shown = useRef(presented);
  shown.current = presented;
  const liveKey = useRef(key);
  liveKey.current = key;
  /** The pending settle of a close, so a finish from gorhom cancels it. */
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Down for good: what it held goes, and the screen hears it once. */
  const finish = useCallback(() => {
    if (settle.current) clearTimeout(settle.current);
    settle.current = null;
    at.current = -1;
    toward.current = -1;
    setHeld(null);
    onClosed();
  }, [onClosed]);
  // The sheet is never up without an item. A selection that ends while it
  // rises (its rise asked for, not yet under way) used to count as "down
  // already": the rise went on and left a blank sheet over the map, the tab
  // bar back under it. Now only a sheet that is down and going nowhere skips
  // the slide; any other is closed, and a close gorhom drops (it saw nothing
  // to close) is settled at once when its snap was dropped, else once the
  // slide would have ended.
  useEffect(() => {
    if (key) {
      body.current?.scrollTo({ y: 0, animated: false });
      return;
    }
    const wasClosing = closing.current;
    closing.current = true;
    if (
      at.current === -1 &&
      toward.current === -1 &&
      animatedIndex.get() <= -1
    ) {
      finish();
      return;
    }
    if (!wasClosing) sheet.current?.close();
    // A snap gorhom dropped leaves `toward` at 0 while the sheet rests at -1,
    // and nothing is left to wait for.
    const frame = requestAnimationFrame(() => {
      if (
        !liveKey.current &&
        toward.current === 0 &&
        at.current === -1 &&
        animatedIndex.get() <= -1
      ) {
        finish();
      }
    });
    settle.current = setTimeout(() => {
      if (liveKey.current) return;
      if (animatedIndex.get() <= -1) finish();
      else sheet.current?.close();
    }, CLOSE_SETTLE_MS);
    return () => {
      cancelAnimationFrame(frame);
      if (settle.current) clearTimeout(settle.current);
      settle.current = null;
    };
  }, [key, finish, animatedIndex]);
  useEffect(() => {
    if (!key || presented !== key) return;
    closing.current = false;
    toward.current = 0;
    sheet.current?.snapToIndex(0);
  }, [key, presented]);
  // Fewer detents than the one it rests at (a road notice after a route, a
  // body that shrank): gorhom keeps the old height, so settle on the top one.
  const last = snapPoints.length - 1;
  const fit = useCallback(
    (index: number) => {
      if (!closing.current && index > last) sheet.current?.snapToIndex(last);
    },
    [last],
  );
  useEffect(() => {
    // After gorhom has taken the new detents in.
    const frame = requestAnimationFrame(() => fit(at.current));
    return () => cancelAnimationFrame(frame);
  }, [fit]);
  // A detent that changes height under a sheet resting on it (the photo
  // measured, a body that grew) moves the sheet without a new snap. Only the
  // presented item's: the next item's detents arrive while the sheet still
  // rests at the last one's, and it will rise to its peek, not there.
  useEffect(() => {
    const height = snapPoints[toward.current];
    if (
      key &&
      shown.current === key &&
      !closing.current &&
      height !== undefined
    )
      onDetent(key, height);
  }, [key, snapPoints, onDetent]);

  const props = item
    ? {
        item,
        municipality,
        onClose: onDismiss,
        onPlace,
        onTrafficConfirmed,
      }
    : null;
  const handle: HandleState = {
    props,
    itemKey,
    scrolled: edge.scrolled,
    onHeader: (key, height) => measure(key, "header", height),
    onDismiss,
    onAdjust: (step) => {
      const next = Math.min(last, Math.max(0, toward.current + step));
      if (next !== toward.current) sheet.current?.snapToIndex(next);
    },
  };
  const entering = reduced ? undefined : FadeIn.duration(timing.fast);

  return (
    <MapSheetContext.Provider value={handle}>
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
        handleComponent={MapSheetHandle}
        onAnimate={(_from, to) => {
          toward.current = to;
          // Nothing to show (a drag on the sheet sliding away): back down.
          if (to >= 0 && !liveKey.current) {
            closing.current = true;
            sheet.current?.close();
            return;
          }
          // The camera starts with the sheet's spring, not after it.
          const height = snapPoints[to];
          if (key && presented === key && height !== undefined)
            onDetent(key, height);
          // A drag that ends closed lets go of the selection as the sheet starts down.
          if (to === -1 && !closing.current) {
            closing.current = true;
            onDismiss();
          }
        }}
        onChange={(index) => {
          at.current = index;
          toward.current = index;
          if (index >= 0 && !liveKey.current) {
            closing.current = true;
            sheet.current?.close();
            return;
          }
          fit(index);
        }}
        onClose={finish}
        style={sheetLift(scheme)}
        backgroundStyle={[
          styles.surface,
          { backgroundColor: colors.background },
          rule,
        ]}
      >
        <BottomSheetScrollView
          ref={body}
          style={styles.scroll}
          contentContainerStyle={{
            paddingLeft: left,
            paddingRight: right,
            paddingBottom: BODY_END,
          }}
          onScroll={edge.onScroll}
          keyboardShouldPersistTaps="handled"
          testID="map-sheet"
        >
          {props ? (
            <Animated.View
              key={itemKey}
              entering={entering}
              onAccessibilityEscape={onDismiss}
              onLayout={(event) =>
                measure(itemKey, "body", event.nativeEvent.layout.height)
              }
              style={[styles.body, item?.kind !== "place" && styles.gutter]}
            >
              <SheetBodyFor
                {...props}
                onLeadLayout={(height) => measure(itemKey, "lead", height)}
              />
            </Animated.View>
          ) : null}
        </BottomSheetScrollView>
      </BottomSheet>
    </MapSheetContext.Provider>
  );
}

const styles = StyleSheet.create({
  surface: {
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

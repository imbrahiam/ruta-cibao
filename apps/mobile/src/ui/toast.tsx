import { useFocusEffect } from "expo-router";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { AccessibilityInfo, Platform, StyleSheet, View } from "react-native";
import {
  KeyboardController,
  KeyboardEvents,
} from "react-native-keyboard-controller";
import Animated, {
  FadeIn,
  FadeOut,
  SlideInDown,
  SlideInUp,
  SlideOutDown,
  SlideOutUp,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FullWindowOverlay } from "react-native-screens";
import { Icon, type IconName } from "./icon";
import { haptic, PressableScale } from "./pressable";
import { Text } from "./text";
import {
  CONTROL_CAP,
  ease,
  floating,
  palettes,
  radius,
  space,
  TOUCH,
  timing,
  useTheme,
  withAlpha,
} from "./theme";

type ToastTone = "success" | "error" | "info";

export type ToastOptions = {
  title: string;
  body?: string;
  tone?: ToastTone;
  /** A compact pill inside the toast, e.g. staff "Deshacer". Tapping it closes the toast. */
  action?: { label: string; icon?: IconName; onPress: () => void };
  /** How long it stays, in ms: 3500 by default, 5000 with an action. */
  duration?: number;
  /** No haptic: the screen already answered (a shake, a mark). */
  silent?: boolean;
};

type Toast = ToastOptions & { id: number; tone: ToastTone };

type ToastApi = {
  show: (toast: ToastOptions) => void;
};

const ToastContext = createContext<ToastApi | null>(null);

const ICONS: Record<ToastTone, IconName> = {
  success: "checkCircle",
  error: "alertCircle",
  info: "info",
};

const ENTER_MS = 280;
const EXIT_MS = 200;
/** A toast already showing follows a change of its edge (a bar arriving) in this time. */
const GLIDE_MS = 200;
const SHOWN_MS = 3500;
const SHOWN_WITH_ACTION_MS = 5000;
/** The longest a toast waits for a screen transition to end. */
const SETTLE_MAX_MS = 700;
/** The gap between a toast and whatever owns the edge it sits on. */
const GAP = space.sm;
const PILL_HEIGHT = 40;

const ENTER_TOP = SlideInUp.duration(ENTER_MS).easing(ease.out);
const EXIT_TOP = SlideOutUp.duration(EXIT_MS).easing(ease.out);
const ENTER_BOTTOM = SlideInDown.duration(ENTER_MS).easing(ease.out);
const EXIT_BOTTOM = SlideOutDown.duration(EXIT_MS).easing(ease.out);
const ENTER_REDUCED = FadeIn.duration(timing.fast);
const EXIT_REDUCED = FadeOut.duration(timing.fast);

/* The mounted provider, for `showToast` from outside React. */
let mountedApi: ToastApi | null = null;

/**
 * Raises a toast from code outside React (a listener, a background task). It
 * is dropped if no `ToastProvider` is mounted yet.
 */
export function showToast(options: ToastOptions) {
  mountedApi?.show(options);
}

function createStore<T>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next: T) {
      if (next === value) return;
      value = next;
      for (const listener of listeners) listener();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/* Where toasts start on the focused screen, when it has chrome at the top. */
const topInset = createStore<number | null>(null);

/*
 * The chrome that owns the bottom on the focused screens (tab bar, action
 * bar), one entry per registration: toasts sit above the tallest.
 */
const bottomEntries = new Map<symbol, number>();
const bottomInset = createStore<number | null>(null);
function syncBottomInset() {
  bottomInset.set(
    bottomEntries.size > 0 ? Math.max(...bottomEntries.values()) : null,
  );
}

/* True while the root stack is moving between screens. */
const settling = createStore(false);
let settleCap: ReturnType<typeof setTimeout> | undefined;

/**
 * Called by the root stack's transition listeners (`app/_layout.tsx`). A toast
 * raised while a screen or sheet is still moving waits for it to land, so two
 * motions never compete. A transition that never reports its end is let go
 * after 700 ms.
 */
export function setNavigationSettling(next: boolean) {
  clearTimeout(settleCap);
  if (next) {
    settleCap = setTimeout(() => settling.set(false), SETTLE_MAX_MS);
  }
  settling.set(next);
}

/**
 * While the calling screen is focused, toasts start at `px` from the top of
 * the window instead of the bottom (the map passes the bottom of its search
 * row: its bottom is a moving sheet). Wins over every bottom inset. `null`
 * keeps the default.
 */
export function useToastTopInset(px: number | null) {
  useFocusEffect(
    useCallback(() => {
      topInset.set(px);
      return () => topInset.set(null);
    }, [px]),
  );
}

/**
 * While the calling screen is focused, `px` is the height of the chrome that
 * owns the bottom of the window (the tab bar, an `ActionBar`), measured from
 * the window's bottom edge; toasts sit 8 pt above it. Chrome that rides the
 * keyboard includes the keyboard. `null` registers nothing.
 */
export function useToastBottomInset(px: number | null) {
  useFocusEffect(
    useCallback(() => {
      if (px === null) return;
      const key = Symbol("toast-bottom-inset");
      bottomEntries.set(key, px);
      syncBottomInset();
      return () => {
        bottomEntries.delete(key);
        syncBottomInset();
      };
    }, [px]),
  );
}

/**
 * The keyboard height the window is heading to: a keyboard that has started
 * to leave already counts as 0, so a toast raised as it goes (after sign-in)
 * is placed where it will rest, not above the keyboard's last frame.
 */
function useKeyboardTarget(): number {
  const [height, setHeight] = useState(() =>
    KeyboardController.isVisible() ? KeyboardController.state().height : 0,
  );
  useEffect(() => {
    const subscriptions = [
      KeyboardEvents.addListener("keyboardWillShow", (event) =>
        setHeight(event.height),
      ),
      KeyboardEvents.addListener("keyboardWillHide", () => setHeight(0)),
    ];
    return () => {
      for (const subscription of subscriptions) subscription.remove();
    };
  }, []);
  return height;
}

/**
 * Transient confirmation, one at a time (a new one replaces it), announced to
 * VoiceOver and paired with its own haptic on the frame it appears, unless
 * `silent`. It sits bottom centre, 8 pt above whatever owns the bottom: a
 * registered bar, the keyboard, or the home indicator; on the map, below the
 * search row. Its place is decided when it appears (a leaving keyboard counts
 * as gone); if that edge moves while it shows, it glides there in 200 ms.
 * Enters from its edge in 280 ms and leaves the same way in 200 ms; reduced
 * motion fades in 150 ms and never glides. A toast raised during a screen
 * transition waits for it to end (at most 700 ms). Never the only record of
 * something important. On iOS it draws in a window overlay above every modal
 * and sheet, mounted only while a toast shows so it never holds a touch.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<Toast | null>(null);
  const [overlay, setOverlay] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const unmount = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const waiting = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pending = useRef<ToastOptions | null>(null);
  const counter = useRef(0);
  const insets = useSafeAreaInsets();
  const { colors, scheme } = useTheme();
  const reduced = useReducedMotion();
  const top = useSyncExternalStore(topInset.subscribe, topInset.get);
  const registered = useSyncExternalStore(
    bottomInset.subscribe,
    bottomInset.get,
  );
  const keyboard = useKeyboardTarget();

  const hide = useCallback(() => {
    clearTimeout(timer.current);
    setCurrent(null);
    // Keep the overlay until the exit has played, then let touches through.
    clearTimeout(unmount.current);
    unmount.current = setTimeout(() => setOverlay(false), EXIT_MS + 50);
  }, []);

  const present = useCallback(
    ({ tone = "success", ...options }: ToastOptions) => {
      counter.current += 1;
      clearTimeout(unmount.current);
      setOverlay(true);
      setCurrent({ ...options, tone, id: counter.current });
      if (!options.silent) {
        haptic(
          tone === "error" ? "error" : tone === "success" ? "success" : "none",
        );
      }
      AccessibilityInfo.announceForAccessibility(
        options.body ? `${options.title}. ${options.body}` : options.title,
      );
      clearTimeout(timer.current);
      timer.current = setTimeout(
        hide,
        options.duration ?? (options.action ? SHOWN_WITH_ACTION_MS : SHOWN_MS),
      );
    },
    [hide],
  );

  const flush = useCallback(() => {
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    clearTimeout(waiting.current);
    present(next);
  }, [present]);

  const show = useCallback<ToastApi["show"]>(
    (options) => {
      pending.current = options;
      clearTimeout(waiting.current);
      // A frame later, so a dismissal started in the same tick is already settling.
      requestAnimationFrame(() => {
        if (!settling.get()) return flush();
        waiting.current = setTimeout(flush, SETTLE_MAX_MS);
      });
    },
    [flush],
  );

  useEffect(
    () =>
      settling.subscribe(() => {
        if (!settling.get()) flush();
      }),
    [flush],
  );

  const api = useMemo(() => ({ show }), [show]);

  useEffect(() => {
    mountedApi = api;
    return () => {
      if (mountedApi === api) mountedApi = null;
      clearTimeout(timer.current);
      clearTimeout(unmount.current);
      clearTimeout(waiting.current);
    };
  }, [api]);

  const atTop = top !== null;
  const bottom = Math.max(registered ?? 0, keyboard, insets.bottom) + GAP;
  const lift = useSharedValue(bottom);
  const placed = useRef<number | null>(null);
  useLayoutEffect(() => {
    const id = current?.id ?? null;
    // A new toast starts where it rests; only the one already showing glides.
    lift.value =
      id !== null && id === placed.current && !reduced
        ? withTiming(bottom, { duration: GLIDE_MS, easing: ease.out })
        : bottom;
    placed.current = id;
  }, [bottom, current, reduced, lift]);
  const lifted = useAnimatedStyle(() => ({ bottom: lift.value }));
  const action = current?.action;
  const onSlab = palettes[scheme === "dark" ? "light" : "dark"];

  const host = (
    <Animated.View
      // One host per edge, so a bottom offset never lingers on a top toast.
      key={atTop ? "top" : "bottom"}
      pointerEvents="box-none"
      style={[styles.host, atTop ? { top } : lifted]}
    >
      {current ? (
        <Animated.View
          key={current.id}
          accessibilityLiveRegion="polite"
          entering={reduced ? ENTER_REDUCED : atTop ? ENTER_TOP : ENTER_BOTTOM}
          exiting={reduced ? EXIT_REDUCED : atTop ? EXIT_TOP : EXIT_BOTTOM}
          style={[
            styles.toast,
            action ? styles.withAction : null,
            floating(scheme),
            { backgroundColor: colors.text },
          ]}
        >
          <Icon
            name={ICONS[current.tone]}
            size={20}
            // The slab is the inverted ink, so its status glyphs take the
            // other scheme's inks (lifted on the dark slab, deep on the light).
            color={
              current.tone === "error"
                ? onSlab.dangerInk
                : current.tone === "success"
                  ? onSlab.successInk
                  : colors.background
            }
          />
          <View style={styles.copy}>
            <Text
              variant="callout"
              weight="600"
              style={{ color: colors.background }}
            >
              {current.title}
            </Text>
            {current.body ? (
              <Text
                variant="callout"
                style={{ color: colors.background, opacity: 0.8 }}
              >
                {current.body}
              </Text>
            ) : null}
          </View>
          {action ? (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={action.label}
              haptic="light"
              hitSlop={(TOUCH - PILL_HEIGHT) / 2}
              onPress={() => {
                hide();
                action.onPress();
              }}
              style={[
                styles.pill,
                { backgroundColor: withAlpha(colors.background, 0.16) },
              ]}
            >
              {action.icon ? (
                <Icon name={action.icon} size={16} color={colors.background} />
              ) : null}
              <Text
                variant="callout"
                weight="600"
                maxFontSizeMultiplier={CONTROL_CAP}
                numberOfLines={1}
                style={{ color: colors.background }}
              >
                {action.label}
              </Text>
            </PressableScale>
          ) : null}
        </Animated.View>
      ) : null}
    </Animated.View>
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {Platform.OS === "ios" ? (
        overlay ? (
          <FullWindowOverlay>{host}</FullWindowOverlay>
        ) : null
      ) : (
        host
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error("useToast outside ToastProvider");
  return api;
}

const styles = StyleSheet.create({
  host: {
    position: "absolute",
    left: space.md,
    right: space.md,
    alignItems: "center",
  },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm + 2,
    paddingVertical: space.sm + 4,
    paddingHorizontal: space.md,
    borderRadius: radius.panel,
    borderCurve: "continuous",
    maxWidth: 480,
  },
  withAction: { paddingRight: space.sm + 4 },
  copy: { flexShrink: 1, gap: 1 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    height: PILL_HEIGHT,
    paddingHorizontal: space.sm + 6,
    borderRadius: radius.pill,
  },
});

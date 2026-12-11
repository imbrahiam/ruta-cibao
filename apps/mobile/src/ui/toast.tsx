import { useFocusEffect } from "expo-router";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { AccessibilityInfo, Platform, StyleSheet, View } from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  SlideInUp,
  SlideOutUp,
  useReducedMotion,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FullWindowOverlay } from "react-native-screens";
import { Icon, type IconName } from "./icon";
import { haptic } from "./pressable";
import { Text } from "./text";
import { ease, floating, radius, space, timing, useTheme } from "./theme";

type ToastTone = "success" | "error" | "info";

type Toast = { id: number; title: string; body?: string; tone: ToastTone };

export type ToastOptions = { title: string; body?: string; tone?: ToastTone };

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
const SHOWN_MS = 3500;
const ENTER = SlideInUp.duration(ENTER_MS).easing(ease.out);
const EXIT = SlideOutUp.duration(EXIT_MS).easing(ease.out);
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

/* Where toasts start on the focused screen, when it has chrome at the top. */
let topInset: number | null = null;
const topListeners = new Set<() => void>();
function setTopInset(next: number | null) {
  if (next === topInset) return;
  topInset = next;
  for (const listener of topListeners) listener();
}
function subscribeTop(listener: () => void) {
  topListeners.add(listener);
  return () => {
    topListeners.delete(listener);
  };
}

/**
 * While the calling screen is focused, toasts start at `px` from the top of
 * the window instead of under the status bar (the map passes the bottom of
 * its search row, so a toast never covers it). `null` keeps the default.
 */
export function useToastTopInset(px: number | null) {
  useFocusEffect(
    useCallback(() => {
      setTopInset(px);
      return () => setTopInset(null);
    }, [px]),
  );
}

/**
 * Transient confirmation. Enters and leaves from the top (where it came from),
 * one at a time, announced to VoiceOver, paired with a haptic on the same frame.
 * Never the only record of something important. On iOS it draws in a window
 * overlay above every modal and sheet, mounted only while a toast shows so it
 * never holds a touch.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<Toast | null>(null);
  const [overlay, setOverlay] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const unmount = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const counter = useRef(0);
  const insets = useSafeAreaInsets();
  const { colors, scheme } = useTheme();
  const reduced = useReducedMotion();
  const top = useSyncExternalStore(subscribeTop, () => topInset);

  const show = useCallback<ToastApi["show"]>(
    ({ title, body, tone = "success" }) => {
      counter.current += 1;
      clearTimeout(unmount.current);
      setOverlay(true);
      setCurrent({ id: counter.current, title, body, tone });
      haptic(
        tone === "error" ? "error" : tone === "success" ? "success" : "none",
      );
      AccessibilityInfo.announceForAccessibility(
        body ? `${title}. ${body}` : title,
      );
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        setCurrent(null);
        // Keep the overlay until the exit has played, then let touches through.
        unmount.current = setTimeout(() => setOverlay(false), EXIT_MS + 50);
      }, SHOWN_MS);
    },
    [],
  );

  const api = useMemo(() => ({ show }), [show]);

  useEffect(() => {
    mountedApi = api;
    return () => {
      if (mountedApi === api) mountedApi = null;
      clearTimeout(timer.current);
      clearTimeout(unmount.current);
    };
  }, [api]);

  const host = (
    <View
      pointerEvents="box-none"
      style={[styles.host, { top: top ?? insets.top + space.sm }]}
    >
      {current ? (
        <Animated.View
          key={current.id}
          entering={reduced ? ENTER_REDUCED : ENTER}
          exiting={reduced ? EXIT_REDUCED : EXIT}
          style={[
            styles.toast,
            floating(scheme),
            { backgroundColor: colors.text },
          ]}
        >
          <Icon
            name={ICONS[current.tone]}
            size={20}
            color={
              current.tone === "error"
                ? colors.danger
                : current.tone === "success"
                  ? colors.success
                  : colors.background
            }
          />
          <View style={styles.copy}>
            <Text
              variant="subhead"
              weight="600"
              style={{ color: colors.background }}
            >
              {current.title}
            </Text>
            {current.body ? (
              <Text
                variant="footnote"
                style={{ color: colors.background, opacity: 0.8 }}
              >
                {current.body}
              </Text>
            ) : null}
          </View>
        </Animated.View>
      ) : null}
    </View>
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
  copy: { flexShrink: 1, gap: 1 },
});

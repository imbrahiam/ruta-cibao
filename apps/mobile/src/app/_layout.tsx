import "@/i18n/polyfills";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { QueryClientProvider } from "@tanstack/react-query";
import { isLiquidGlassAvailable } from "expo-glass-effect";
import {
  DarkTheme,
  DefaultTheme,
  type ErrorBoundaryProps,
  router,
  Stack,
  ThemeProvider,
  usePathname,
} from "expo-router";
import { getFocusedRouteNameFromRoute } from "expo-router/react-navigation";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { Platform, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import {
  SafeAreaInsetsContext,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { loadAppearance } from "@/features/appearance/theme-store";
import { AppListeners } from "@/features/auth/app-listeners";
import { welcomeStartStep } from "@/features/onboarding/store";
import { WelcomeGate } from "@/features/onboarding/welcome-gate";
import { I18nProvider } from "@/i18n/provider";
import { forgetPreviousInstall } from "@/lib/install-guard";
import { queryClient, wireQueryLifecycle } from "@/lib/query";
import { ChoiceDialogHost } from "@/ui/choice-dialog";
import { CrashView, crashHomePending, settleCrashHome } from "@/ui/crash-view";
import { preloadIconFonts } from "@/ui/icon";
import { LaunchVeil, setLaunchVeilAwaits } from "@/ui/launch-veil";
import { largeTitleOptions } from "@/ui/navigation";
import { palettes, timing, useScheme } from "@/ui/theme";
import { setNavigationSettling, ToastProvider } from "@/ui/toast";
import { SheetFrame, WindowInsetsContext } from "@/ui/window-insets";

SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({ duration: 250, fade: true });
wireQueryLifecycle();

export const unstable_settings = {
  anchor: "(tabs)",
};

/**
 * Catches a render failure the app survives and puts it in the server log.
 *
 * Without this the screen closes to a red box in development and to a blank
 * screen in a release build, with nothing anywhere a maintainer can read. It
 * renders above the providers (`ui/crash-view.tsx`).
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return <CrashView error={error} retry={retry} scope="root" />;
}

function navigationTheme(scheme: "light" | "dark") {
  const base = scheme === "dark" ? DarkTheme : DefaultTheme;
  const colors = palettes[scheme];
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.accentInk,
      background: colors.background,
      card: colors.background,
      text: colors.text,
      border: colors.line,
      notification: colors.danger,
    },
  };
}

const fullScreenModal = {
  presentation: "fullScreenModal",
  headerShown: false,
} as const;
/**
 * A page sheet for a task with its own close: forms, a new consultation, and
 * every sheet built around a multi-line field (a reply, a staff note), which
 * a form sheet's keyboard frame would cover.
 */
const pageSheet = { presentation: "modal", headerShown: false } as const;

let systemSheetRadius: boolean | null = null;
/**
 * iOS 26 draws sheets with the device's concentric radius, so the app sets
 * none there; elsewhere every sheet gets the same one, declared only here.
 */
function sheetCorner() {
  systemSheetRadius ??= Platform.OS === "ios" && isLiquidGlassAvailable();
  return systemSheetRadius ? {} : { sheetCornerRadius: 24 };
}

/**
 * An iOS sheet starts below the status bar, but the insets screens read are
 * the window's: a sheet that padded its top by them opened with its close a
 * status bar lower than every other sheet's (Gestión, its weekly report).
 * Inside a sheet the top inset is zero, so every sheet's header row sits in
 * the same place. Android presents these full screen and keeps the inset.
 */
function SheetInsets({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <WindowInsetsContext.Provider value={insets}>
      <SafeAreaInsetsContext.Provider value={{ ...insets, top: 0 }}>
        <SheetFrame>{children}</SheetFrame>
      </SafeAreaInsetsContext.Provider>
    </WindowInsetsContext.Provider>
  );
}

function isSheet(presentation: string | undefined) {
  return (
    Platform.OS === "ios" &&
    (presentation === "modal" ||
      presentation === "pageSheet" ||
      presentation === "formSheet")
  );
}

/** A short interruption over the current screen. Sheets that exist to type open at 1. */
function formSheet(detents: number[] | "fitToContents") {
  return {
    presentation: "formSheet",
    headerShown: false,
    sheetAllowedDetents: detents,
    sheetGrabberVisible: true,
    ...sheetCorner(),
  } as const;
}

/**
 * Detail pages put their hero under the system bar on iOS: a transparent
 * header with the round back chevron (ink, like every `NavButton`). The
 * system edge effect is hidden: the pages draw their own `ScrollEdge` band
 * once the hero has scrolled away, and two effects must never stack. Android
 * keeps the screens' own floating buttons.
 */
function detailHeader(scheme: "light" | "dark") {
  return Platform.OS === "ios"
    ? ({
        headerShown: true,
        headerTransparent: true,
        title: "",
        headerBackButtonDisplayMode: "minimal",
        headerShadowVisible: false,
        headerTintColor: palettes[scheme].text,
        scrollEdgeEffects: { top: "hidden" },
      } as const)
    : ({ headerShown: false } as const);
}

/** The tab each `(tabs)` route is, by the name `getFocusedRouteNameFromRoute` gives. */
const TAB_TITLES = {
  index: "map",
  discover: "discover",
  consultations: "consultations",
  contributions: "contributions",
} as const;

/**
 * Toasts wait while the root stack moves (`ui/toast.tsx`). A removal starts
 * settling at once, so a toast raised in the same tick as a dismissal already
 * waits; the native transition events carry it to the end.
 */
const settleListeners = {
  beforeRemove: () => setNavigationSettling(true),
  transitionStart: () => setNavigationSettling(true),
  transitionEnd: () => setNavigationSettling(false),
};

/** Longest wait for the map after a crash's "Volver al inicio". */
const CRASH_HOME_WAIT = 1500;

/**
 * After the root crash view's "Volver al inicio": no screen draws (the one
 * that crashed would only crash again) until the stack is back at the map.
 */
function useLeaveCrash() {
  const [leaving, setLeaving] = useState(crashHomePending);
  const pathname = usePathname();
  const asked = useRef(false);
  useEffect(() => {
    if (!leaving) return;
    const done = () => {
      settleCrashHome();
      setLeaving(false);
    };
    if (pathname === "/") {
      done();
      return;
    }
    if (!asked.current) {
      asked.current = true;
      if (router.canDismiss()) router.dismissAll();
      router.navigate("/");
    }
    const timer = setTimeout(done, CRASH_HOME_WAIT);
    return () => clearTimeout(timer);
  }, [leaving, pathname]);
  return leaving;
}

function RootStack({ scheme }: { scheme: "light" | "dark" }) {
  const tabs = useTranslations("tabs");
  const leavingCrash = useLeaveCrash();
  const reportSheet = formSheet([0.75, 1]);
  const detail = detailHeader(scheme);
  // The tabs keep no header, but their title is what a pushed page's back
  // button (and its long-press history) names: the focused tab, in words.
  const tabsOptions = useCallback(
    ({
      route,
    }: {
      route: Parameters<typeof getFocusedRouteNameFromRoute>[0];
    }) => {
      const name = getFocusedRouteNameFromRoute(route) ?? "index";
      const key = TAB_TITLES[name as keyof typeof TAB_TITLES] ?? "map";
      return { headerShown: false, title: tabs(key) };
    },
    [tabs],
  );
  return (
    <Stack
      screenOptions={{ headerBackButtonDisplayMode: "minimal" }}
      screenListeners={settleListeners}
      screenLayout={({ children, options }) =>
        leavingCrash ? (
          <View style={{ flex: 1, backgroundColor: palettes[scheme].page }} />
        ) : isSheet(options.presentation) ? (
          <SheetInsets>{children}</SheetInsets>
        ) : (
          children
        )
      }
    >
      <Stack.Screen name="(tabs)" options={tabsOptions} />
      <Stack.Screen name="account" options={pageSheet} />
      {/* Gestión and its report are sheets wherever they open from (over
          the account sheet, from a notice), never a full page under one. */}
      <Stack.Screen name="staff/index" options={pageSheet} />
      <Stack.Screen name="staff/step-up" options={formSheet([1])} />
      <Stack.Screen name="staff/note" options={pageSheet} />
      <Stack.Screen name="staff/report/[id]" options={pageSheet} />
      <Stack.Screen
        name="search"
        // Choosing a result fades the screen out quickly over the map's move.
        options={{
          ...fullScreenModal,
          animation: "fade",
          animationDuration: timing.fast,
        }}
      />
      <Stack.Screen
        name="notifications"
        options={{
          presentation: "card",
          ...largeTitleOptions(palettes[scheme].page),
        }}
      />
      <Stack.Screen name="place/[slug]" options={detail} />
      <Stack.Screen name="place/report" options={reportSheet} />
      <Stack.Screen name="safety/report" options={reportSheet} />
      <Stack.Screen name="place/claim" options={pageSheet} />
      <Stack.Screen name="route/[id]" options={detail} />
      <Stack.Screen name="consultation/[slug]" options={detail} />
      <Stack.Screen name="consultation/reply" options={pageSheet} />
      <Stack.Screen name="consultation/new" options={pageSheet} />
      <Stack.Screen name="contribute" options={formSheet("fitToContents")} />
      <Stack.Screen name="contribute/place" options={pageSheet} />
      <Stack.Screen name="contribute/traffic" options={pageSheet} />
      <Stack.Screen
        name="s/[kind]/[ref]"
        options={{ headerShown: false, animation: "none" }}
      />
      <Stack.Screen name="pick-location" options={fullScreenModal} />
      <Stack.Screen
        name="welcome"
        options={{
          ...fullScreenModal,
          gestureEnabled: false,
          animation: "fade",
        }}
      />
      <Stack.Screen
        name="sign-in"
        options={{
          presentation: "modal",
          headerShown: false,
          gestureEnabled: true,
        }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  const scheme = useScheme();
  // What the first screen is, decided while the splash is up: the welcome
  // (from this step) or, with null, the map.
  const [welcomeStep, setWelcomeStep] = useState<number | null>();

  useEffect(() => {
    // Settled one by one: startup continues even if local state is unreadable.
    void Promise.allSettled([
      welcomeStartStep(),
      forgetPreviousInstall(),
      loadAppearance(),
      preloadIconFonts(),
    ]).then(([welcome]) => {
      const step = welcome.status === "fulfilled" ? welcome.value : null;
      setLaunchVeilAwaits(step === null ? "map" : "welcome");
      setWelcomeStep(step);
      SplashScreen.hideAsync();
    });
  }, []);

  if (welcomeStep === undefined) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
        <I18nProvider>
          <QueryClientProvider client={queryClient}>
            <ThemeProvider value={navigationTheme(scheme)}>
              <BottomSheetModalProvider>
                <ToastProvider>
                  <StatusBar style="auto" />
                  <RootStack scheme={scheme} />
                  <AppListeners />
                  <WelcomeGate step={welcomeStep} />
                  <LaunchVeil />
                  <ChoiceDialogHost />
                </ToastProvider>
              </BottomSheetModalProvider>
            </ThemeProvider>
          </QueryClientProvider>
        </I18nProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}

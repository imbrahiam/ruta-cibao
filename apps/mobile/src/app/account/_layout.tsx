import { isLiquidGlassAvailable } from "expo-glass-effect";
import { type ErrorBoundaryProps, router, Stack } from "expo-router";
import { useNavigationState } from "expo-router/react-navigation";
import type { ReactElement } from "react";
import { Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { CrashView } from "@/ui/crash-view";
import { largeTitleOptions } from "@/ui/navigation";
import { radius, useTheme } from "@/ui/theme";
import { WindowInsets } from "@/ui/window-insets";

export const unstable_settings = { anchor: "index" };

let systemSheetRadius: boolean | null = null;

/**
 * A bottom sheet over the account pages; the sheets replace one another, never
 * stack. iOS 26 gives it the device's concentric radius; elsewhere it is set
 * here once. A sheet that opens on a typed field opens at 1.
 */
function sheet(detents: number[] | "fitToContents") {
  systemSheetRadius ??= Platform.OS === "ios" && isLiquidGlassAvailable();
  return {
    presentation: "formSheet",
    headerShown: false,
    sheetAllowedDetents: detents,
    sheetGrabberVisible: true,
    ...(systemSheetRadius ? {} : { sheetCornerRadius: radius.panel }),
  } as const;
}

function AccountSheetContent({
  children,
  routeKey,
}: {
  children: ReactElement;
  routeKey: string;
}) {
  // Android renders a sheet entered as the first route as a full screen.
  const first = useNavigationState(
    (state) => state.routes[0]?.key === routeKey,
  );
  return first ? (
    <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
      {children}
    </SafeAreaView>
  ) : (
    children
  );
}

/**
 * A crash inside the account sheet stays in the sheet: the same crash view
 * as the root's, with the sheet's close.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <CrashView
      error={error}
      retry={retry}
      scope="account"
      onClose={() => router.dismiss()}
    />
  );
}

/**
 * Your account lives behind the avatar in every tab's header, not in a tab:
 * a sheet with its own stack. The root page closes the sheet; the pages
 * pushed from it have the system back, named "Cuenta" by the root's title.
 * The reputation sheets (ranks, a badge, the resident seal, inviting,
 * entering a code) are sheets of their own.
 */
export default function AccountLayout() {
  const { colors } = useTheme();
  const t = useTranslations("account");
  return (
    <Stack
      screenOptions={{
        ...largeTitleOptions(colors.page),
        headerLargeTitleEnabled: false,
        contentStyle: { backgroundColor: colors.page },
        // Android draws the round chevron in the bar's left view instead.
        // The pages here keep a small centred title over dense blocks: the
        // soft edge let a scrolled line read through beside "Perfil" and
        // tinted the glass back with whatever passed under it (a violet rank
        // emblem). The hard edge covers what scrolls under the bar.
        ...(Platform.OS === "ios"
          ? {
              headerBackVisible: true,
              ...(isLiquidGlassAvailable()
                ? ({ scrollEdgeEffects: { top: "hard" } } as const)
                : null),
            }
          : null),
      }}
      screenLayout={({ children, options, route }) =>
        Platform.OS === "android" && options.presentation === "formSheet" ? (
          <AccountSheetContent routeKey={route.key}>
            {children}
          </AccountSheetContent>
        ) : options.presentation === "fullScreenModal" ? (
          <WindowInsets>{children}</WindowInsets>
        ) : (
          children
        )
      }
    >
      <Stack.Screen
        name="index"
        options={{ title: t("title"), headerShown: false }}
      />
      <Stack.Screen name="rank" options={sheet([0.65, 1])} />
      <Stack.Screen name="badge/[id]" options={sheet("fitToContents")} />
      <Stack.Screen name="resident" options={sheet("fitToContents")} />
      <Stack.Screen name="invite" options={sheet([0.7, 1])} />
      <Stack.Screen name="redeem" options={sheet([1])} />
      <Stack.Screen
        name="invite-contacts"
        options={{ presentation: "fullScreenModal", headerShown: false }}
      />
    </Stack>
  );
}

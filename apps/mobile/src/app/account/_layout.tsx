import { isLiquidGlassAvailable } from "expo-glass-effect";
import { Stack } from "expo-router";
import { useNavigationState } from "expo-router/react-navigation";
import type { ReactElement } from "react";
import { Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { largeTitleOptions } from "@/ui/navigation";
import { IconButton } from "@/ui/surfaces";
import { radius, useTheme } from "@/ui/theme";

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
 * Your account lives behind the avatar in every tab's header, not in a tab:
 * a sheet with its own stack. The root page closes the sheet; the pages
 * pushed from it have a back button. The reputation sheets (ranks, a badge,
 * the resident seal, inviting, entering a code) are sheets of their own.
 */
export default function AccountLayout() {
  const { colors } = useTheme();
  const tc = useTranslations("common");
  return (
    <Stack
      screenOptions={({ navigation }) => ({
        ...largeTitleOptions(),
        headerLargeTitleEnabled: false,
        contentStyle: { backgroundColor: colors.page },
        headerBackVisible: false,
        headerLeft: navigation.canGoBack()
          ? () => (
              <IconButton
                icon="chevronLeft"
                label={tc("back")}
                variant="glass"
                onPress={navigation.goBack}
              />
            )
          : undefined,
      })}
      screenLayout={({ children, options, route }) =>
        Platform.OS === "android" && options.presentation === "formSheet" ? (
          <AccountSheetContent routeKey={route.key}>
            {children}
          </AccountSheetContent>
        ) : (
          children
        )
      }
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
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

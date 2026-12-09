import { router, Stack } from "expo-router";
import { useNavigationState } from "expo-router/react-navigation";
import { X } from "lucide-react-native";
import type { ReactElement } from "react";
import { Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { largeTitleOptions } from "@/ui/navigation";
import { IconButton } from "@/ui/surfaces";

export const unstable_settings = { anchor: "index" };

/** A bottom sheet over the account pages; the sheets replace one another, never stack. */
function sheet(detents: number[] | "fitToContents") {
  return {
    presentation: "formSheet",
    headerShown: false,
    sheetAllowedDetents: detents,
    sheetGrabberVisible: true,
    sheetCornerRadius: 24,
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
 * pushed from it have the system back. The reputation sheets (ranks, a badge,
 * the resident seal, inviting, entering a code) are sheets of their own.
 */
export default function AccountLayout() {
  const t = useTranslations("tabs");
  const tc = useTranslations("common");
  return (
    <Stack
      screenOptions={largeTitleOptions()}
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
      <Stack.Screen
        name="index"
        options={{
          title: t("account"),
          headerRight: () => (
            <IconButton
              icon={X}
              label={tc("close")}
              variant="glass"
              onPress={() => router.back()}
            />
          ),
        }}
      />
      <Stack.Screen name="rank" options={sheet([0.65, 1])} />
      <Stack.Screen name="badge/[id]" options={sheet("fitToContents")} />
      <Stack.Screen name="resident" options={sheet("fitToContents")} />
      <Stack.Screen name="invite" options={sheet("fitToContents")} />
      <Stack.Screen name="redeem" options={sheet([0.7, 1])} />
      <Stack.Screen
        name="invite-contacts"
        options={{ presentation: "fullScreenModal", headerShown: false }}
      />
    </Stack>
  );
}

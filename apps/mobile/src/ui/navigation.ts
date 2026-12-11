import { isLiquidGlassAvailable } from "expo-glass-effect";
import { router } from "expo-router";
import type { NativeStackNavigationOptions } from "expo-router/native-stack";
import { createElement } from "react";
import { Platform, View } from "react-native";
import { useTranslations } from "use-intl";
import { NavButton } from "./surfaces";
import { space } from "./theme";

/** Android's back in a system bar: the same round chevron as every other page. */
function HeaderBack() {
  const t = useTranslations("common");
  // Flat (an elevation shadow clips to a square in the native bar), with a
  // gap before the title.
  return createElement(
    View,
    { style: { marginRight: space.md } },
    createElement(NavButton, {
      icon: "chevronLeft",
      label: t("back"),
      onPress: () => router.back(),
      flat: true,
    }),
  );
}

/**
 * Tab roots and list pages use the system large title that collapses into the
 * bar on scroll. Content scrolling under the transparent bar is softened by
 * the system: the scroll edge effect on iOS 26, a chrome blur before it.
 *
 * The screen's scroll view must be its first native descendant (follow first
 * children from the screen: no view, header menu or banner before it), with
 * `contentInsetAdjustmentBehavior="automatic"`; otherwise the system finds no
 * content and draws neither the effect nor the collapse.
 *
 * On Android the bar takes the page colour (`page`) and the round chevron in
 * place of Material's arrow.
 */
export function largeTitleOptions(page?: string): NativeStackNavigationOptions {
  const ios = Platform.OS === "ios";
  return {
    headerLargeTitleEnabled: true,
    headerTransparent: ios,
    headerShadowVisible: false,
    headerLargeTitleShadowVisible: false,
    headerBackButtonDisplayMode: "minimal",
    ...(ios
      ? isLiquidGlassAvailable()
        ? ({ scrollEdgeEffects: { top: "soft" } } as const)
        : ({ headerBlurEffect: "systemChromeMaterial" } as const)
      : {
          headerBackVisible: false,
          headerLeft: ({ canGoBack }) =>
            canGoBack ? createElement(HeaderBack) : null,
          ...(page ? { headerStyle: { backgroundColor: page } } : null),
        }),
  };
}

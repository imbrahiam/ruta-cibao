import { isLiquidGlassAvailable } from "expo-glass-effect";
import { router, useNavigation, useRoute } from "expo-router";
import type { NativeStackNavigationOptions } from "expo-router/native-stack";
import { createElement, useEffect } from "react";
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
 * bar on scroll. Content scrolling under the transparent bar is covered by
 * the system: the hard scroll edge effect on iOS 26 (the soft one let a
 * scrolled row read through beside the small title: "Salud" over a clinic's
 * name), a chrome blur before it.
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
        ? ({ scrollEdgeEffects: { top: "hard" } } as const)
        : ({ headerBlurEffect: "systemChromeMaterial" } as const)
      : {
          headerBackVisible: false,
          headerLeft: ({ canGoBack }) =>
            canGoBack ? createElement(HeaderBack) : null,
          ...(page ? { headerStyle: { backgroundColor: page } } : null),
        }),
  };
}

type TabNavigation = {
  addListener: (event: "tabPress", listener: () => void) => () => void;
  isFocused: () => boolean;
  getState: () => {
    routes: ReadonlyArray<{
      key: string;
      state?: { key?: string; index?: number };
    }>;
  };
  dispatch: (action: { type: "POP_TO_TOP"; target: string }) => void;
};

/**
 * For a tab whose stack pushes pages under the tab bar (Descubrir's
 * categories): a tap on the tab while it is already showing pops its stack to
 * the root. The native tab bar only does this when the stack's navigation
 * controller is the tab's direct child, which the nested expo-router stack is
 * not reliably, so the tap stayed inside the category. Call it in the tab's
 * own `_layout`. A tap that switches to the tab is left alone (the tab is not
 * focused yet when it fires), and on a stack already at its root it does
 * nothing.
 */
export function usePopToRootOnTabPress() {
  const navigation = useNavigation() as unknown as TabNavigation;
  const { key } = useRoute();
  useEffect(
    () =>
      navigation.addListener("tabPress", () => {
        if (!navigation.isFocused()) return;
        const stack = navigation
          .getState()
          .routes.find((route) => route.key === key)?.state;
        if (stack?.key && (stack.index ?? 0) > 0) {
          navigation.dispatch({ type: "POP_TO_TOP", target: stack.key });
        }
      }),
    [navigation, key],
  );
}

import { useSegments } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { useEffect, useRef } from "react";
import { DynamicColorIOS, Platform } from "react-native";
import { useTranslations } from "use-intl";
import { haptic } from "@/ui/pressable";
import { palettes, useScheme } from "@/ui/theme";

/**
 * Four peers, always labelled: Mapa, Descubrir, Consultas, Aportes. Your
 * account is not a tab; it is the avatar in each tab's header. The system tab
 * bar (Liquid Glass on iOS 26) owns the transitions and recedes on scroll;
 * tapping the current tab pops its stack to the root.
 */
export default function TabsLayout() {
  const t = useTranslations("tabs");
  const scheme = useScheme();
  const colors = palettes[scheme];
  const tint =
    Platform.OS === "ios"
      ? DynamicColorIOS({
          light: palettes.light.accentInk,
          dark: palettes.dark.accentInk,
        })
      : colors.accentInk;

  // The system bar has no selection haptic of its own: tick when the tab
  // segment changes, not on first mount.
  const tab = (useSegments() as readonly string[])[1];
  const previous = useRef(tab);
  useEffect(() => {
    if (previous.current !== tab) void haptic("selection");
    previous.current = tab;
  }, [tab]);

  return (
    <NativeTabs
      tintColor={tint}
      minimizeBehavior="onScrollDown"
      {...(Platform.OS === "android" && {
        backgroundColor: colors.background,
        indicatorColor: colors.accentSoft,
        labelVisibilityMode: "labeled",
      })}
    >
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>{t("map")}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "map", selected: "map.fill" }}
          md="map"
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="discover">
        <NativeTabs.Trigger.Label>{t("discover")}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "safari", selected: "safari.fill" }}
          md="explore"
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="consultations">
        <NativeTabs.Trigger.Label>
          {t("consultations")}
        </NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "bubble.left", selected: "bubble.left.fill" }}
          md="forum"
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="contributions">
        <NativeTabs.Trigger.Label>
          {t("contributions")}
        </NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "rectangle.stack", selected: "rectangle.stack.fill" }}
          md="layers"
        />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

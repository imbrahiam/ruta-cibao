import { useSegments } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { useEffect, useRef } from "react";
import { DynamicColorIOS, Platform } from "react-native";
import { useTranslations } from "use-intl";
import { ICONS } from "@/ui/icon-names";
import { haptic } from "@/ui/pressable";
import {
  type TabIconName,
  type TabIconSource,
  useTabIconSource,
} from "@/ui/tab-icons";
import { palettes, useScheme } from "@/ui/theme";

/**
 * A tab's symbol: SF Symbol outline and `.fill` when selected on iOS, the
 * Material Symbol outline and solid glyph (drawn as images) on Android.
 */
function tabIcon(name: TabIconName, android: TabIconSource | null) {
  const { ios, iosFilled } = ICONS[name];
  const sf = { default: ios, selected: iosFilled };
  return android ? (
    <NativeTabs.Trigger.Icon sf={sf} src={android} />
  ) : (
    <NativeTabs.Trigger.Icon sf={sf} md={ICONS[name].android} />
  );
}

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
  const icons = {
    map: useTabIconSource("map"),
    compass: useTabIconSource("compass"),
    messages: useTabIconSource("messages"),
    stack: useTabIconSource("stack"),
  };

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
        {tabIcon("map", icons.map)}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="discover">
        <NativeTabs.Trigger.Label>{t("discover")}</NativeTabs.Trigger.Label>
        {tabIcon("compass", icons.compass)}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="consultations">
        <NativeTabs.Trigger.Label>
          {t("consultations")}
        </NativeTabs.Trigger.Label>
        {tabIcon("messages", icons.messages)}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="contributions">
        <NativeTabs.Trigger.Label>
          {t("contributions")}
        </NativeTabs.Trigger.Label>
        {tabIcon("stack", icons.stack)}
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

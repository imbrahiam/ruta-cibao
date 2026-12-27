import { NativeTabs } from "expo-router/native-tabs";
import { DynamicColorIOS, Platform } from "react-native";
import { useTranslations } from "use-intl";
import { useMapSheetOpen } from "@/features/map/sheet-state";
import { ICONS } from "@/ui/icon-names";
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
 * bar (Liquid Glass on iOS 26) owns the transitions; tapping the current tab
 * pops its stack to the root. It is silent, like the system's, and steps
 * aside while the map's place sheet is open.
 *
 * It never minimises: iOS 26 folds a minimised bar into one bubble that only
 * expands on the first tap (so switching tabs fails silently), keeps it
 * folded after a pushed page pops, and while folded the bottom of each tab's
 * header buttons was cut off.
 */
export default function TabsLayout() {
  const t = useTranslations("tabs");
  const scheme = useScheme();
  const colors = palettes[scheme];
  const sheetOpen = useMapSheetOpen();
  const tint =
    Platform.OS === "ios"
      ? DynamicColorIOS({
          light: palettes.light.accentInk,
          dark: palettes.dark.accentInk,
        })
      : colors.accentInk;

  const icons = {
    map: useTabIconSource("map"),
    compass: useTabIconSource("compass"),
    messages: useTabIconSource("messages"),
    stack: useTabIconSource("stack"),
  };

  return (
    <NativeTabs
      hidden={sheetOpen}
      tintColor={tint}
      minimizeBehavior="never"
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
      <NativeTabs.Trigger name="discover" disablePopToTop>
        <NativeTabs.Trigger.Label>{t("discover")}</NativeTabs.Trigger.Label>
        {tabIcon("compass", icons.compass)}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="consultations" disablePopToTop>
        <NativeTabs.Trigger.Label>
          {t("consultations")}
        </NativeTabs.Trigger.Label>
        {tabIcon("messages", icons.messages)}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="contributions" disablePopToTop>
        <NativeTabs.Trigger.Label>
          {t("contributions")}
        </NativeTabs.Trigger.Label>
        {tabIcon("stack", icons.stack)}
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

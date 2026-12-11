import { isLiquidGlassAvailable } from "expo-glass-effect";
import type { ReactNode } from "react";
import {
  Platform,
  ScrollView,
  type ScrollViewProps,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";
import { ScrollViewMarker } from "react-native-screens/experimental";

const NATIVE_EDGE = Platform.OS === "ios" && isLiquidGlassAvailable();

/**
 * Wraps a tab root's scroll view so the native tab controller finds it: the
 * glass tab bar gets its scroll edge effect and scrolls the list to top on a
 * tap of the active tab (the bar itself never minimises). The top edge stays hidden
 * because `BrandHeader` draws its own fade. On Android and before iOS 26 it
 * is a plain flex view.
 *
 * Its only child must be the scroll view itself (a ScrollView or FlatList):
 * the native marker looks at its direct child and asserts in debug builds
 * when that is any other view. Anything that wraps the list (a `Reveal`)
 * goes outside; a FlashList takes `TabScrollView` as its scroll component.
 *
 * Fallback, only if the simulator shows no bottom effect: drop the marker and
 * pin one `ScrollEdge edge="bottom"` (56 high, page colour) above the bar
 * here. Never both.
 */
export function TabScrollMarker({
  children,
  style,
}: {
  children: NonNullable<ReactNode>;
  style?: StyleProp<ViewStyle>;
}) {
  if (!NATIVE_EDGE) {
    return <View style={[styles.fill, style]}>{children}</View>;
  }
  return (
    <ScrollViewMarker
      style={[styles.fill, style]}
      scrollEdgeEffects={{ top: "hidden", bottom: "soft" }}
    >
      {children}
    </ScrollViewMarker>
  );
}

/**
 * Wraps a scroll view that runs under a header drawing its own `ScrollEdge`
 * (a sheet's bar, a page's hero) and turns iOS 26's own edge effect off on
 * it. Left on, the soft effect spreads above the list's top edge over the
 * header and cuts its round buttons flat. `bottom` keeps the bottom effect
 * off too (a page with nothing pinned below). Elsewhere a plain flex view.
 * Same rule as `TabScrollMarker`: its only child is the scroll view.
 */
export function HeaderScrollMarker({
  children,
  bottom = "automatic",
  style,
}: {
  children: NonNullable<ReactNode>;
  bottom?: "automatic" | "hidden";
  style?: StyleProp<ViewStyle>;
}) {
  if (!NATIVE_EDGE) {
    return <View style={[styles.fill, style]}>{children}</View>;
  }
  return (
    <ScrollViewMarker
      style={[styles.fill, style]}
      scrollEdgeEffects={{ top: "hidden", bottom }}
    >
      {children}
    </ScrollViewMarker>
  );
}

/**
 * A FlashList's `renderScrollComponent` on a tab root: FlashList's own root
 * is a plain view, so the marker goes around the scroll view inside it.
 * FlashList calls it as a function with its ref among the props.
 */
export function TabScrollView(props: ScrollViewProps) {
  return (
    <TabScrollMarker>
      <ScrollView {...props} />
    </TabScrollMarker>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});

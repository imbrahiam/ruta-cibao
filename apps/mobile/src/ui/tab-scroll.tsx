import { isLiquidGlassAvailable } from "expo-glass-effect";
import type { ReactNode } from "react";
import {
  Platform,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";
import { ScrollViewMarker } from "react-native-screens/experimental";

const NATIVE_EDGE = Platform.OS === "ios" && isLiquidGlassAvailable();

/**
 * Wraps a tab root's list (ScrollView, FlatList, FlashList) so the native tab
 * controller finds it: the glass tab bar gets its scroll edge effect,
 * minimises on scroll and scrolls the list to top on a tap of the active tab.
 * The top edge stays hidden because `BrandHeader` draws its own fade. On
 * Android and before iOS 26 it is a plain flex view.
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

const styles = StyleSheet.create({
  fill: { flex: 1 },
});

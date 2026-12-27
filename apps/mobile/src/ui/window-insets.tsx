import { createContext, type ReactNode, useContext, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import {
  type EdgeInsets,
  SafeAreaInsetsContext,
} from "react-native-safe-area-context";
import { useTheme } from "./theme";

/** The window's own insets, kept while a sheet reports a zero top inset. */
export const WindowInsetsContext = createContext<EdgeInsets | null>(null);

/**
 * A full-screen modal opened inside a sheet covers the status bar, so it reads
 * the window's real insets again.
 */
export function WindowInsets({ children }: { children: ReactNode }) {
  const real = useContext(WindowInsetsContext);
  return (
    // It starts at the window's top, whatever sheet it opened from.
    <SheetTopContext.Provider value={0}>
      {real ? (
        <SafeAreaInsetsContext.Provider value={real}>
          {children}
        </SafeAreaInsetsContext.Provider>
      ) : (
        children
      )}
    </SheetTopContext.Provider>
  );
}

/**
 * How far below the window's top the sheet a screen is in starts. Inside an
 * iOS sheet, `measureInWindow` answers in the sheet's own coordinates, so a
 * screen that places something against the window (an empty state at the
 * screen's centre) adds this. Zero outside a sheet.
 */
export const SheetTopContext = createContext(0);

/**
 * Wraps the content of an iOS sheet and tells it where the sheet starts:
 * sheets rest on the window's bottom edge, so their top is the window's
 * height less theirs. The measuring layer is absolute, so a sheet sized to
 * its content keeps its height.
 *
 * A sheet sized to its content (or to a detent) is taller than what it holds
 * by the home indicator's band, which iOS 26 leaves as clear glass: the sheet
 * surface carries on under the content so no blurred strip of the page
 * shows at its bottom edge.
 */
export function SheetFrame({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const { height: window } = useWindowDimensions();
  const [height, setHeight] = useState<number | null>(null);
  const top = height === null ? 0 : Math.max(0, Math.round(window - height));
  return (
    <SheetTopContext.Provider value={top}>
      {children}
      {/* After the content (a sheet sized to its content measures its first
          child), drawn beneath it. */}
      <View
        pointerEvents="none"
        style={[styles.underlay, { backgroundColor: colors.background }]}
      />
      <View
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
      />
    </SheetTopContext.Provider>
  );
}

const styles = StyleSheet.create({
  underlay: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: -120,
    zIndex: -1,
  },
});

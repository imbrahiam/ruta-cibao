import { createContext, type ReactNode, useContext } from "react";
import {
  type EdgeInsets,
  SafeAreaInsetsContext,
} from "react-native-safe-area-context";

/** The window's own insets, kept while a sheet reports a zero top inset. */
export const WindowInsetsContext = createContext<EdgeInsets | null>(null);

/**
 * A full-screen modal opened inside a sheet covers the status bar, so it reads
 * the window's real insets again.
 */
export function WindowInsets({ children }: { children: ReactNode }) {
  const real = useContext(WindowInsetsContext);
  return real ? (
    <SafeAreaInsetsContext.Provider value={real}>
      {children}
    </SafeAreaInsetsContext.Provider>
  ) : (
    children
  );
}

import { MaterialSymbols_400Regular } from "@expo-google-fonts/material-symbols/400Regular";
import { MaterialSymbols_400Regular_Filled } from "@expo-google-fonts/material-symbols/400Regular_Filled";
import { MaterialSymbols_500Medium } from "@expo-google-fonts/material-symbols/500Medium";
import { MaterialSymbols_500Medium_Filled } from "@expo-google-fonts/material-symbols/500Medium_Filled";
import { MaterialSymbols_600SemiBold } from "@expo-google-fonts/material-symbols/600SemiBold";
import { MaterialSymbols_600SemiBold_Filled } from "@expo-google-fonts/material-symbols/600SemiBold_Filled";
import { loadAsync } from "expo-font";
import type { IconWeight } from "./icon";

export type IconFont = { name: string; font: number };

const fonts: Record<IconWeight, { outline: IconFont; filled: IconFont }> = {
  regular: {
    outline: {
      name: "MaterialSymbols_400Regular",
      font: MaterialSymbols_400Regular,
    },
    filled: {
      name: "MaterialSymbols_400Regular_Filled",
      font: MaterialSymbols_400Regular_Filled,
    },
  },
  medium: {
    outline: {
      name: "MaterialSymbols_500Medium",
      font: MaterialSymbols_500Medium,
    },
    filled: {
      name: "MaterialSymbols_500Medium_Filled",
      font: MaterialSymbols_500Medium_Filled,
    },
  },
  semibold: {
    outline: {
      name: "MaterialSymbols_600SemiBold",
      font: MaterialSymbols_600SemiBold,
    },
    filled: {
      name: "MaterialSymbols_600SemiBold_Filled",
      font: MaterialSymbols_600SemiBold_Filled,
    },
  },
};

/**
 * Load every symbol font before the first screen, so a glyph never paints as
 * an empty box and the tab icons can switch to the solid font at once.
 */
export const iconFonts: typeof fonts | null = fonts;

export async function preloadIconFonts(): Promise<void> {
  const all = Object.values(fonts).flatMap((pair) => [
    pair.outline,
    pair.filled,
  ]);
  await loadAsync(Object.fromEntries(all.map((f) => [f.name, f.font])));
}

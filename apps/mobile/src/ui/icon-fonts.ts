import type { IconWeight } from "./icon";

/** A Material Symbols font file, as `SymbolView` takes it on Android. */
export type IconFont = { name: string; font: number };

/** The Material Symbols fonts exist on Android only; iOS draws SF Symbols. */
export const iconFonts: Record<
  IconWeight,
  { outline: IconFont; filled: IconFont }
> | null = null;

export async function preloadIconFonts(): Promise<void> {}

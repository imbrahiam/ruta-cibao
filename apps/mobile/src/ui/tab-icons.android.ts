import { renderToImageAsync } from "expo-font";
import { useEffect, useState } from "react";
import { iconFonts, preloadIconFonts } from "./icon-fonts";
import type { TabIconName, TabIconSource } from "./tab-icons";

export type { TabIconName, TabIconSource } from "./tab-icons";

/**
 * The code points of the tab symbols in the Material Symbols font. The native
 * tab bar takes an image per state, and `md` names only ever draw the outline,
 * so the outline and the solid glyph are rendered from the two fonts here.
 */
const CODE_POINTS = {
  map: 58715,
  compass: 59514,
  messages: 57535,
  stack: 58683,
} as const satisfies Record<TabIconName, number>;

const SIZE = 24;

/** The outline and solid image of a tab's symbol; null until both are drawn. */
export function useTabIconSource(name: TabIconName): TabIconSource | null {
  const [source, setSource] = useState<TabIconSource | null>(null);
  useEffect(() => {
    const fonts = iconFonts;
    if (!fonts) return;
    let live = true;
    const glyph = String.fromCharCode(CODE_POINTS[name]);
    const draw = (font: { name: string }) =>
      renderToImageAsync(glyph, {
        fontFamily: font.name,
        size: SIZE,
        color: "white",
        lineHeight: SIZE,
      });
    preloadIconFonts()
      .then(() =>
        Promise.all([draw(fonts.regular.outline), draw(fonts.regular.filled)]),
      )
      .then(([outline, filled]) => {
        if (live) setSource({ default: outline, selected: filled });
      })
      .catch(() => {
        // expected: the tab keeps its outline `md` icon when rendering fails.
      });
    return () => {
      live = false;
    };
  }, [name]);
  return source;
}

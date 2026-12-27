import { useSyncExternalStore } from "react";
import {
  Appearance as NativeAppearance,
  Platform,
  useColorScheme,
  useWindowDimensions,
} from "react-native";
import { cubicBezier, Easing } from "react-native-reanimated";
import { useIncreaseContrast } from "./a11y";

/**
 * Design tokens for the Vínculo palette. Pine green marks interactive elements.
 *
 * The light set is clean: white cards on a paper that is only a breath warm
 * (never green: a stronger tint read as dirty on a phone), under a near
 * neutral ink, so the pine and the category colours are the only colour on
 * a screen. The dark set is a pine-tinted charcoal under a warm soft white.
 * Surfaces step by lightness alone.
 *
 * The old token names (`background`, `surface`, `fill`, `accent`, ...) stay
 * and point at the Vínculo values, so screens keep working; the native names
 * (`paper2`, `line`, `brandSoft`, ...) are there too for new code.
 *
 * Contrast: `textTertiary` is the lightest text allowed (5.6:1 on a card,
 * 5.1:1 on the page, 4.8:1 on `paper3`). `accentInk` is the pine as text, a
 * glyph, a ring or a native
 * control's tint (`seedColor`) on a surface: it lifts to mint in dark mode.
 * `accent` is the pine as a fill only; as ink on a dark card it falls to about
 * 2:1, so never pass it as a text, glyph or tint colour.
 *
 * Every value a component uses comes from here: a one-off hex is a bug.
 */
const light = {
  /** Sheets and the surface under a sheet's content. */
  background: "#FFFFFF",
  /** The page on the tabs and pushed screens: a warm paper field cards sit on. */
  page: "#F6F5F3",
  paper2: "#F8F7F5",
  paper3: "#EEEDEA",
  line: "#E5E4E1",
  card: "#FFFFFF",

  /** Inset grouped screens: the canvas, and the slab rows rest on. */
  grouped: "#F6F5F3",
  groupedRow: "#FFFFFF",
  /** Things floating over the map or content: sheets, search bar, map buttons. */
  elevated: "#FFFFFF",
  surface: "#FFFFFF",
  inset: "#F8F7F5",
  fill: "#F8F7F5",
  fillPressed: "#EEEDEA",
  separator: "#E5E4E1",
  hairline: "#E5E4E1",

  text: "#151718",
  textSecondary: "#57585A",
  textTertiary: "#66686A",
  textDisabled: "#B1B2B4",

  /** The mark's pine: the selected tab, links, the verified seal, map pins. */
  brand: "#28594A",
  /** Pressed, and as text on its own soft tint. */
  brandDeep: "#1F4739",
  /** A tonal button or a picked chip. */
  brandSoft: "#E6EFEB",
  accent: "#28594A",
  accentPressed: "#1F4739",
  accentSoft: "#E6EFEB",
  /** Pine as text, a ring or a glyph on a surface. */
  accentInk: "#28594A",
  onAccent: "#FFFFFF",
  /** The one main action's fill and its label: pine in light, a light pill in dark. */
  primary: "#28594A",
  primaryPressed: "#1F4739",
  onPrimary: "#FFFFFF",
  /** A text field's resting border, and its border while focused. */
  fieldBorder: "#858481",
  fieldFocus: "#28594A",
  pin: "#28594A",
  onPin: "#FFFFFF",
  pine: "#28594A",
  onPine: "#FFFFFF",

  onStatus: "#FFFFFF",
  success: "#26734E",
  successInk: "#226B48",
  successSoft: "rgba(38, 115, 78, 0.13)",
  warning: "#B37104",
  warningInk: "#8A5600",
  warningSoft: "rgba(179, 113, 4, 0.13)",
  danger: "#C4342B",
  dangerInk: "#B42D25",
  dangerSoft: "rgba(196, 52, 43, 0.10)",
  /** Support given to a post or a place. */
  heart: "#DF3549",
  /** "You are here" on the map. */
  locate: "#2D6CE0",
  scrim: "rgba(21, 23, 24, 0.32)",
  shadow: "#151718",
  glass: "rgba(255, 255, 255, 0.92)",
} as const;

type PaletteShape = { [K in keyof typeof light]: string };

const dark: PaletteShape = {
  background: "#0E1310",
  page: "#0E1310",
  paper2: "#1C221F",
  paper3: "#252C29",
  line: "#2B322F",
  card: "#151B18",

  grouped: "#0E1310",
  groupedRow: "#151B18",
  elevated: "#151B18",
  surface: "#151B18",
  inset: "#1C221F",
  fill: "#1C221F",
  fillPressed: "#252C29",
  separator: "#2B322F",
  hairline: "#2B322F",

  text: "#F1F0EC",
  textSecondary: "#B6BCB9",
  textTertiary: "#939A97",
  textDisabled: "#575C5A",

  brand: "#28594A",
  brandDeep: "#8ED5BA",
  brandSoft: "#1A352B",
  accent: "#28594A",
  accentPressed: "#1F4739",
  accentSoft: "#1A352B",
  accentInk: "#8ED5BA",
  onAccent: "#FFFFFF",
  primary: "#E4F2EB",
  primaryPressed: "#CFE6DB",
  onPrimary: "#0E1310",
  fieldBorder: "#727976",
  fieldFocus: "#F1F0EC",
  pin: "#28594A",
  onPin: "#FFFFFF",
  pine: "#28594A",
  onPine: "#FFFFFF",

  onStatus: "#FFFFFF",
  success: "#56C290",
  successInk: "#56C290",
  successSoft: "rgba(86, 194, 144, 0.16)",
  warning: "#E9AD44",
  warningInk: "#E9AD44",
  warningSoft: "rgba(233, 173, 68, 0.16)",
  danger: "#F16E64",
  dangerInk: "#F68C84",
  dangerSoft: "rgba(241, 110, 100, 0.16)",
  heart: "#F46072",
  locate: "#5D97FF",
  scrim: "rgba(0, 0, 0, 0.58)",
  shadow: "#000000",
  glass: "rgba(21, 27, 24, 0.92)",
};

export type Palette = PaletteShape;

/** Increase Contrast: text, lines and field borders darken; everything else is unchanged. */
const lightContrast: Palette = {
  ...light,
  textSecondary: "#3B3C3E",
  textTertiary: "#57585A",
  line: "#B9B8B5",
  separator: "#B9B8B5",
  hairline: "#B9B8B5",
  fieldBorder: "#7B7A77",
};
const darkContrast: Palette = {
  ...dark,
  textSecondary: "#D0D6D3",
  textTertiary: "#B6BCB9",
  line: "#4E5451",
  separator: "#4E5451",
  hairline: "#4E5451",
  fieldBorder: "#767C79",
};

export const palettes: { light: Palette; dark: Palette } = {
  light,
  dark,
};

type MapPalette = {
  ground: string;
  park: string;
  water: string;
  waterLabel: string;
  road: string;
  roadEdge: string;
  highway: string;
  label: string;
  labelStrong: string;
  labelMuted: string;
  labelHalo: string;
  adminLine: string;
  /** Dims the country around the province. */
  veil: string;
  /** MapKit's muted street-zoom ground, which the veil must match. */
  appleGround: string;
};

/**
 * The basemap, as tokens: `features/map/basemap.ts` turns these into the
 * Google Maps style, so re-tinting the map is a change here, not in the style.
 */
export const mapPalettes: { light: MapPalette; dark: MapPalette } = {
  light: {
    ground: "#F3F3F3",
    park: "#E6EBE6",
    water: "#D6DDE3",
    waterLabel: "#8A97A1",
    road: "#FFFFFF",
    roadEdge: "#E3E3E3",
    highway: "#DADADA",
    label: "#5E5E5E",
    labelStrong: "#2B2B2B",
    labelMuted: "#8A8A8A",
    labelHalo: "#FFFFFF",
    adminLine: "#C9C9C9",
    veil: "rgba(255, 255, 255, 0.5)",
    appleGround: "#F7F7EF",
  },
  dark: {
    ground: "#1B1B1B",
    park: "#1F241F",
    water: "#0E1418",
    waterLabel: "#4E5A62",
    road: "#2E2E2E",
    roadEdge: "#232323",
    highway: "#3D3D3D",
    label: "#8C8C8C",
    labelStrong: "#CFCFCF",
    labelMuted: "#7A7A7A",
    labelHalo: "#1B1B1B",
    adminLine: "#3A3A3A",
    veil: "rgba(0, 0, 0, 0.45)",
    appleGround: "#202D40",
  },
};

export type Scheme = keyof typeof palettes;

/* ------------------------------------------------------------------ */
/* Appearance: system, light or dark, remembered per viewer            */
/* ------------------------------------------------------------------ */

export type AppearanceChoice = "system" | "light" | "dark";

let appearance: AppearanceChoice = "system";
const appearanceListeners = new Set<() => void>();

/**
 * Forces the app's own light or dark interface, or hands it back to the
 * system. The override reaches native chrome too (tab bar, sheets, alerts), and
 * every component that reads the scheme through `useScheme`/`useTheme`
 * re-renders. Persistence lives in `features/appearance/theme-store`.
 */
export function applyAppearance(next: AppearanceChoice) {
  NativeAppearance.setColorScheme(next === "system" ? "unspecified" : next);
  if (next === appearance) return;
  appearance = next;
  for (const listener of appearanceListeners) listener();
}

function subscribeAppearance(listener: () => void) {
  appearanceListeners.add(listener);
  return () => {
    appearanceListeners.delete(listener);
  };
}

/** The viewer's choice; re-renders the caller when it changes. */
export function useAppearance(): AppearanceChoice {
  return useSyncExternalStore(subscribeAppearance, () => appearance);
}

/**
 * Same subscription under its old name: map code keys its overlays on it so
 * they repaint when the look changes.
 */
export const useThemeId = useAppearance;

export function useScheme(): Scheme {
  // Subscribing here makes every themed component re-render on a switch,
  // memoised or not.
  useAppearance();
  return useColorScheme() === "dark" ? "dark" : "light";
}

export function useTheme() {
  const scheme = useScheme();
  const contrast = useIncreaseContrast();
  const colors = contrast
    ? scheme === "dark"
      ? darkContrast
      : lightContrast
    : palettes[scheme];
  return { scheme, colors, contrast };
}

/* ------------------------------------------------------------------ */
/* Pin tones                                                           */
/* ------------------------------------------------------------------ */

/**
 * The colour of a kind of thing on the map. Categories carry an admin-chosen
 * hex; each folds onto the nearest of these by hue so the map keeps one family
 * of colours beside the brand green. Each is dark enough for white text at
 * 4.5:1, so one tone fills a pin, a badge and the main button of its sheet.
 * `blocked`, `caution` and `trail` are picked by what the thing is (road
 * state, eco route), never by hue.
 */
export const PIN_TONES = {
  pine: "#28594A",
  /** Green categories (parks, sport, pharmacies): a leaf green, never the brand's pine. */
  moss: "#5E7F2B",
  clay: "#B5523B",
  ochre: "#94661A",
  sky: "#2F6C96",
  plum: "#7B5596",
  slate: "#5A5C61",
  blocked: "#C8372D",
  caution: "#9C6400",
  trail: "#2F7D57",
} as const;

type PinToneName = keyof typeof PIN_TONES;

/** Which of the seven hue tones an admin hex folds onto (`slate` when malformed or grey). */
function pinToneName(hex: string | null | undefined): PinToneName {
  const value = (hex ?? "").trim().replace(/^#/, "");
  if (!/^[0-9a-f]{6}$/i.test(value)) return "slate";
  const rgb = Number.parseInt(value, 16);
  const r = ((rgb >> 16) & 0xff) / 255;
  const g = ((rgb >> 8) & 0xff) / 255;
  const b = (rgb & 0xff) / 255;
  const high = Math.max(r, g, b);
  const delta = high - Math.min(r, g, b);
  if (high <= 0 || delta / high <= 0.25) return "slate";
  let hue =
    high === r
      ? 60 * (((g - b) / delta) % 6)
      : high === g
        ? 60 * ((b - r) / delta + 2)
        : 60 * ((r - g) / delta + 4);
  if (hue < 0) hue += 360;
  if (hue < 20 || hue >= 335) return "clay";
  if (hue < 65) return "ochre";
  if (hue < 170) return "moss";
  if (hue < 250) return "sky";
  return "plum";
}

/**
 * The tone (a `#RRGGBB` string) for an admin colour. A chip, a list row, a
 * badge and a pin of one kind must all use this, so they match. A value that
 * already is `blocked`, `caution` or `trail` keeps it.
 */
export function pinTone(hex: string | null | undefined): string {
  const upper = (hex ?? "").trim().toUpperCase();
  for (const fixed of ["blocked", "caution", "trail"] as const) {
    if (PIN_TONES[fixed] === upper) return PIN_TONES[fixed];
  }
  return PIN_TONES[pinToneName(hex)];
}

function channels(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.replace(/^#/, ""), 16);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

/** `hex` at `alpha` (0 to 1) as an rgba() string. */
export function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = channels(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** `hex` moved `white` (0 to 1) of the way toward white. */
export function toward(hex: string, white: number): string {
  const [r, g, b] = channels(hex);
  const lift = (c: number) => Math.round(c + (255 - c) * white);
  return `rgb(${lift(r)}, ${lift(g)}, ${lift(b)})`;
}

/**
 * A category colour as a badge's glyph ink and its wash. The tones are tuned
 * for paper; on a dark page the ink lifts toward white and the wash deepens so
 * the glyph still reads.
 */
export function badgeColors(tone: string, scheme: Scheme) {
  return {
    ink: scheme === "dark" ? toward(tone, 0.45) : tone,
    wash: withAlpha(tone, scheme === "dark" ? 0.3 : 0.14),
  };
}

/** A steady, soft colour per name for initials: fill and ink pairs. */
const PERSON_TONES = [
  { fill: ["#F7E3D9", "#3D261D"], ink: ["#A44E2C", "#F2B298"] }, // clay
  { fill: ["#DDE8F4", "#1E2F42"], ink: ["#2C5D8F", "#9BC4EE"] }, // sea
  { fill: ["#E6EFEB", "#1A352B"], ink: ["#1F4739", "#8ED5BA"] }, // pine
  { fill: ["#F6ECD2", "#3A311A"], ink: ["#8A6410", "#EED28C"] }, // sun
  { fill: ["#ECE3F3", "#30243D"], ink: ["#6A4A9E", "#CBB1EE"] }, // plum
  { fill: ["#DCEEEC", "#1C3532"], ink: ["#2D706A", "#90D5CD"] }, // teal
] as const;

export function personTone(name: string | null | undefined, scheme: Scheme) {
  let sum = 0;
  for (const char of name ?? "") sum += char.codePointAt(0) ?? 0;
  const tone = PERSON_TONES[sum % PERSON_TONES.length] ?? PERSON_TONES[0];
  const at = scheme === "dark" ? 1 : 0;
  return { fill: tone.fill[at], ink: tone.ink[at] };
}

/* ------------------------------------------------------------------ */
/* Space, radius, type, motion                                         */
/* ------------------------------------------------------------------ */

/** 4pt grid. `gutter` is the screen's side padding. */
export const space = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 16,
  gutter: 20,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

/** Field 12, option 16, card 22, hero card 28, sheet 32. */
export const radius = {
  sm: 8,
  field: 12,
  input: 14,
  option: 16,
  card: 22,
  hero: 28,
  panel: 32,
  frame: 32,
  pill: 999,
} as const;

export const metrics = {
  gutter: 20,
  radiusField: 12,
  radiusCard: 22,
  radiusPanel: 32,
  /** The native tap size; the smallest visible control is 44. */
  tap: 48,
  /** Reading width on wide screens. */
  readable: 640,
  form: 520,
} as const;

/** Minimum touch target: 44pt on iOS, 48dp on Android. */
export const TOUCH = Platform.select({ ios: 44, default: 48 });

/**
 * Type scale: figure 56 and figureSm 40 for the one number a screen exists
 * for, headline 34 and sheetTitle 26 for the question a step or sheet asks,
 * title 22 for section titles, heading 17 and body 16 for rows, callout 14 for
 * meta. Nothing is smaller than 14. Text scales with the user's Dynamic Type
 * setting; layouts must never assume a fixed height.
 *
 * The older names stay and map onto the same scale.
 */
export const type = {
  /** The single big number of a screen: points, an amount, an ETA. Tabular. */
  figure: {
    fontSize: 56,
    lineHeight: 60,
    fontWeight: "600",
    letterSpacing: -1.5,
  },
  figureSm: {
    fontSize: 40,
    lineHeight: 46,
    fontWeight: "600",
    letterSpacing: -1,
  },
  /** The question of a step or a screen. */
  headline: {
    fontSize: 34,
    lineHeight: 40,
    fontWeight: "700",
    letterSpacing: -0.8,
  },
  /** The title of a sheet. */
  sheetTitle: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: "700",
    letterSpacing: -0.6,
  },
  /** The sentence under a step's headline, and the text typed in a field. */
  lead: {
    fontSize: 17,
    lineHeight: 24,
    fontWeight: "400",
    letterSpacing: -0.2,
  },
  display: {
    fontSize: 34,
    lineHeight: 40,
    fontWeight: "700",
    letterSpacing: -0.6,
  },
  /** A brand header's title. */
  header: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "700",
    letterSpacing: -0.6,
  },
  title: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "600",
    letterSpacing: -0.4,
  },
  heading: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: "600",
    letterSpacing: -0.35,
  },
  body: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: "400",
    letterSpacing: -0.1,
  },
  bodyStrong: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: "600",
    letterSpacing: -0.1,
  },
  callout: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "400",
    letterSpacing: -0.1,
  },
  label: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "600",
    letterSpacing: -0.1,
  },
  caption: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "400",
    letterSpacing: -0.1,
  },

  // Older names.
  largeTitle: {
    fontSize: 34,
    lineHeight: 40,
    fontWeight: "700",
    letterSpacing: -0.6,
  },
  title1: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "700",
    letterSpacing: -0.6,
  },
  title2: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "600",
    letterSpacing: -0.4,
  },
  title3: {
    fontSize: 20,
    lineHeight: 25,
    fontWeight: "600",
    letterSpacing: -0.3,
  },
  subhead: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "400",
    letterSpacing: -0.1,
  },
  footnote: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "400",
    letterSpacing: -0.1,
  },
  /** A section label: sentence case in the interface font, never tiny caps. */
  overline: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "600",
    letterSpacing: -0.1,
  },
} as const;

export type TypeVariant = keyof typeof type;

/**
 * How far Dynamic Type may grow each variant. Reading text goes to 2.0 (the
 * WCAG 200 % bar); titles are capped lower in proportion, so a title is still
 * larger than body text at every size.
 */
export const TYPE_CAP: Record<TypeVariant, number> = {
  figure: 1.2,
  figureSm: 1.2,
  largeTitle: 1.3,
  display: 1.3,
  headline: 1.3,
  header: 1.4,
  title1: 1.4,
  sheetTitle: 1.5,
  title: 1.6,
  title2: 1.6,
  title3: 1.6,
  heading: 2,
  body: 2,
  bodyStrong: 2,
  lead: 2,
  label: 2,
  callout: 2,
  caption: 2,
  subhead: 2,
  footnote: 2,
  overline: 2,
};

/** Text inside fixed-shape controls: chips, tags, segmented, tiles, the search placeholder. */
export const CONTROL_CAP = 1.4;

/** At this font scale shelves, carousels and tile grids become lists. */
const LARGE_TEXT_SCALE = 1.35;

export function useLargeText(): boolean {
  return useWindowDimensions().fontScale >= LARGE_TEXT_SCALE;
}

/** Curves from the animate-expo skill. Never ease-in on UI. */
export const ease = {
  out: Easing.bezier(0.23, 1, 0.32, 1),
  inOut: Easing.bezier(0.77, 0, 0.175, 1),
  sheet: Easing.bezier(0.32, 0.72, 0, 1),
} as const;

/** Timing functions for Reanimated CSS transitions (state-driven, no gesture). */
export const curve = {
  out: cubicBezier(0.23, 1, 0.32, 1),
  inOut: cubicBezier(0.77, 0, 0.175, 1),
} as const;

/**
 * The app's springs, by meaning; every `withSpring` passes one of these.
 * `settle` for layout and progress, `snap` for selection (a marker, a pin, a
 * chip's thumb), `pop` for success only (the sent mark, an earned badge),
 * `sheet` for panels.
 */
export const spring = {
  settle: { duration: 400, dampingRatio: 1 },
  snap: { duration: 350, dampingRatio: 0.8 },
  pop: { duration: 450, dampingRatio: 0.65 },
  sheet: { duration: 300, dampingRatio: 0.8 },
} as const;

/**
 * Durations (ms) for state-driven timing, all on `curve.out`/`ease.out`:
 * `fast` for fades and exits, `base` for a step or a row moving, `slow` for
 * progress, `image` for a photo fading in (0 under reduced motion).
 */
export const timing = {
  fast: 150,
  base: 220,
  slow: 320,
  image: 200,
} as const;

/**
 * Native `Motion`: quick is `snappy(0.22)`, settle `spring(0.42, bounce 0.18)`,
 * rise `spring(0.5, bounce 0.1)`; a bounce of b is a damping ratio of 1 - b.
 * Everything honours reduced motion: no scale, no shake, no offset.
 */
export const motion = {
  quick: { duration: 220 },
  settle: { duration: 420, dampingRatio: 0.82 },
  rise: { duration: 320, dampingRatio: 0.9 },
  /** Delay between siblings rising into place, and how far they travel. */
  riseStagger: 40,
  riseOffset: 8,
  /** Only the first six siblings stagger; the rest rise with the sixth. */
  riseMaxStagger: 5,
  /** How far a pressed control gives: pills and chips, then whole cards. */
  pressScale: 0.96,
  cardPressScale: 0.985,
} as const;

/** Elevation for floating things over the map and the round header buttons: a wide, soft drop. */
export function floating(scheme: Scheme) {
  return {
    shadowColor: palettes[scheme].shadow,
    shadowOpacity: scheme === "dark" ? 0.5 : 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  } as const;
}

/**
 * The map sheet's lip: a soft shadow cast upward onto the map in light; none
 * in dark, where the lifted sheet surface is its own edge.
 */
export function sheetLift(scheme: Scheme) {
  if (scheme === "dark") return {} as const;
  return {
    shadowColor: palettes.light.shadow,
    shadowOpacity: 0.1,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -4 },
  } as const;
}

/** A card resting on the page: a faint ambient shadow in light, none in dark (the fill separates it). */
export function raised(scheme: Scheme) {
  if (scheme === "dark") return {} as const;
  return {
    shadowColor: palettes.light.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 2,
  } as const;
}

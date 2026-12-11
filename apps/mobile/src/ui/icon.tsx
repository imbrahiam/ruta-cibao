import { SymbolView } from "expo-symbols";
import { Platform } from "react-native";
import { iconFonts } from "./icon-fonts";
import { SvgIcon } from "./icon-glyphs";
import { ICONS, type IconEntry, type IconName } from "./icon-names";
import { type Palette, useTheme } from "./theme";

export { preloadIconFonts } from "./icon-fonts";
export type { IconName } from "./icon-names";

/** Match the weight of the text beside the icon. */
export type IconWeight = "regular" | "medium" | "semibold";

/** The same three weights drawn by hand for the glyphs that are not symbols. */
const SVG_STROKE: Record<IconWeight, number> = {
  regular: 1.75,
  medium: 2,
  semibold: 2.25,
};

/**
 * Category icons are data: an official picks one in the admin panel and it is
 * stored by its Lucide name. This is the set the admin can choose from (the 38
 * `categoryIconNames` of the contract); an unknown name falls back to a pin
 * rather than to nothing.
 */
const CATEGORY_ICONS: Record<string, IconName> = {
  bed: "bed",
  "bed-double": "bedDouble",
  bike: "bike",
  "building-2": "building",
  bus: "bus",
  car: "car",
  church: "church",
  "cloud-rain": "cloudRain",
  coffee: "coffee",
  construction: "construction",
  cross: "cross",
  droplets: "droplets",
  fuel: "fuel",
  footprints: "trail",
  "graduation-cap": "graduationCap",
  hospital: "hospital",
  landmark: "landmark",
  leaf: "leaf",
  lightbulb: "lightbulb",
  "map-pin": "pin",
  "messages-square": "messages",
  mountain: "mountain",
  "octagon-x": "octagonX",
  pill: "pill",
  route: "route",
  "shopping-bag": "shoppingBag",
  "shopping-basket": "shoppingBasket",
  store: "store",
  tent: "tent",
  "trash-2": "trash",
  trees: "trees",
  "triangle-alert": "warning",
  trophy: "trophy",
  utensils: "utensils",
  waves: "waves",
  wheat: "wheat",
  wifi: "wifi",
  wrench: "wrench",
};

export function categoryIcon(name: string | null | undefined): IconName {
  return (name && CATEGORY_ICONS[name]) || "pin";
}

type IconProps = {
  name: IconName;
  size?: number;
  color?: keyof Palette | (string & {});
  weight?: IconWeight;
  /** The solid glyph, for a selected or switched-on state. */
  filled?: boolean;
  /** Without one the icon is decorative and hidden from screen readers. */
  accessibilityLabel?: string;
};

/**
 * An SF Symbol on iOS and a Material Symbol on Android, by one app-level name.
 * Decorative by default: the label next to it is what a screen reader hears.
 */
export function Icon({
  name,
  size = 20,
  color = "text",
  weight = "medium",
  filled = false,
  accessibilityLabel,
}: IconProps) {
  const { colors } = useTheme();
  // A glyph in "accent" is pine on a surface, so it takes the ink that stays
  // legible in dark mode; the fill colour is for backgrounds.
  const key = color === "accent" ? "accentInk" : color;
  const resolved = key in colors ? colors[key as keyof Palette] : key;
  const entry: IconEntry = ICONS[name];
  const hidden = accessibilityLabel
    ? ({
        accessible: true,
        accessibilityRole: "image",
        accessibilityLabel,
      } as const)
    : ({
        accessibilityElementsHidden: true,
        importantForAccessibility: "no",
      } as const);

  const ios = filled ? entry.iosFilled : entry.ios;
  const android = entry.android;
  if (Platform.OS === "ios" ? !ios : !android) {
    if (!entry.svg) return null;
    return (
      <SvgIcon
        glyph={entry.svg}
        size={size}
        color={resolved}
        strokeWidth={SVG_STROKE[weight]}
        filled={filled}
      />
    );
  }

  const pair = iconFonts?.[weight];
  return (
    <SymbolView
      name={{ ios: ios ?? undefined, android: android ?? undefined }}
      size={size}
      tintColor={resolved}
      type="monochrome"
      weight={
        pair
          ? { ios: weight, android: filled ? pair.filled : pair.outline }
          : weight
      }
      {...hidden}
    />
  );
}

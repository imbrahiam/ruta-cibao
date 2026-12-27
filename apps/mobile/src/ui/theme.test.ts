import { expect, mock, test } from "bun:test";

// The tokens only need the modules to load; nothing here renders.
mock.module("react-native", () => ({
  AccessibilityInfo: {},
  Appearance: {},
  Platform: { OS: "android", select: <T>(by: { default: T }) => by.default },
  useColorScheme: () => "light",
  useWindowDimensions: () => ({ fontScale: 1 }),
}));
mock.module("react-native-reanimated", () => ({
  cubicBezier: () => null,
  Easing: { bezier: () => null },
}));

const { PIN_TONES, badgeColors, palettes } = await import("./theme");

type Rgb = [number, number, number];

function parse(color: string): { rgb: Rgb; alpha: number } {
  if (color.startsWith("#")) {
    const value = Number.parseInt(color.slice(1), 16);
    return {
      rgb: [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff],
      alpha: 1,
    };
  }
  const [r = 0, g = 0, b = 0, alpha = 1] = (color.match(/[\d.]+/g) ?? []).map(
    Number,
  );
  return { rgb: [r, g, b], alpha };
}

/** `color` as it looks painted over the opaque `under`. */
function over(color: string, under: Rgb): Rgb {
  const { rgb, alpha } = parse(color);
  return [0, 1, 2].map(
    (i) => (rgb[i] ?? 0) * alpha + (under[i] ?? 0) * (1 - alpha),
  ) as Rgb;
}

function luminance(rgb: Rgb): number {
  const [r = 0, g = 0, b = 0] = rgb.map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast of `ink` on `fill`, both painted over `surface`. */
function contrast(ink: string, fill: string, surface: string): number {
  const ground = over(fill, parse(surface).rgb);
  const a = luminance(over(ink, ground));
  const b = luminance(ground);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** Where text, a tag or a control can rest. */
const SURFACES = ["page", "card", "background", "paper2", "paper3"] as const;
const SCHEMES = ["light", "dark"] as const;
const TEXT = 4.5;
const SHAPE = 3;

const cases = SCHEMES.flatMap((scheme) =>
  SURFACES.map((surface) => ({ scheme, surface })),
);

test.each(cases)("$scheme text reads on $surface", ({ scheme, surface }) => {
  const colors = palettes[scheme];
  for (const ink of [
    "text",
    "textSecondary",
    "textTertiary",
    "accentInk",
    "dangerInk",
    "successInk",
    "warningInk",
  ] as const) {
    const ratio = contrast(colors[ink], colors[surface], colors[surface]);
    expect(ratio, `${ink} on ${surface}`).toBeGreaterThanOrEqual(TEXT);
  }
});

test.each(cases)(
  "$scheme status text reads on its own wash over $surface",
  ({ scheme, surface }) => {
    const colors = palettes[scheme];
    for (const status of ["danger", "success", "warning"] as const) {
      const ratio = contrast(
        colors[`${status}Ink`],
        colors[`${status}Soft`],
        colors[surface],
      );
      expect(ratio, `${status} on ${surface}`).toBeGreaterThanOrEqual(TEXT);
    }
  },
);

test.each(cases)(
  "$scheme control outlines and status glyphs show on $surface",
  ({ scheme, surface }) => {
    const colors = palettes[scheme];
    // `fieldBorder` is the whole of an unpicked radio; the rest are glyphs.
    for (const shape of [
      "fieldBorder",
      "fieldFocus",
      "danger",
      "success",
      "warning",
      "heart",
      "locate",
    ] as const) {
      const ratio = contrast(colors[shape], colors[surface], colors[surface]);
      expect(ratio, `${shape} on ${surface}`).toBeGreaterThanOrEqual(SHAPE);
    }
    for (const tone of Object.values(PIN_TONES)) {
      const { ink, wash } = badgeColors(tone, scheme);
      expect(
        contrast(ink, wash, colors[surface]),
        `badge ${tone} on ${surface}`,
      ).toBeGreaterThanOrEqual(SHAPE);
    }
  },
);

for (const scheme of SCHEMES) {
  test(`${scheme} filled controls carry their labels`, () => {
    const colors = palettes[scheme];
    const pairs = [
      ["onPrimary", "primary"],
      ["onPrimary", "primaryPressed"],
      ["onAccent", "accent"],
      ["onPin", "pin"],
      ["accentInk", "accentSoft"],
    ] as const;
    for (const [ink, fill] of pairs) {
      expect(
        contrast(colors[ink], colors[fill], colors[fill]),
        `${ink} on ${fill}`,
      ).toBeGreaterThanOrEqual(TEXT);
    }
    for (const tone of Object.values(PIN_TONES)) {
      expect(contrast("#FFFFFF", tone, tone), tone).toBeGreaterThanOrEqual(
        TEXT,
      );
    }
  });
}

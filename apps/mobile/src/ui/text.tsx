import type { ReactNode } from "react";
import {
  Text as NativeText,
  type TextProps as NativeTextProps,
  type TextStyle,
} from "react-native";
import {
  type Palette,
  TYPE_CAP,
  type TypeVariant,
  type,
  useTheme,
} from "./theme";

export type TextTone =
  | "primary"
  | "secondary"
  | "tertiary"
  | "accent"
  | "danger"
  | "success"
  | "warning"
  | "onAccent"
  | "onPine"
  | "onInk";

/** The palette colour of each text tone; a glyph beside the text takes the same. */
export const TEXT_TONE: Record<TextTone, keyof Palette> = {
  primary: "text",
  secondary: "textSecondary",
  tertiary: "textTertiary",
  accent: "accentInk",
  danger: "dangerInk",
  success: "successInk",
  warning: "warningInk",
  onAccent: "onAccent",
  onPine: "onPine",
  onInk: "onAccent",
};

export type TextProps = Omit<NativeTextProps, "style"> & {
  variant?: TypeVariant;
  tone?: TextTone;
  weight?: TextStyle["fontWeight"];
  align?: TextStyle["textAlign"];
  /** Tabular figures, for counts and times that change in place. */
  tabular?: boolean;
  /** A superseded value (a rejected amount), struck through. */
  strike?: boolean;
  /** Kept for old call sites; labels are sentence case, so avoid it. */
  uppercase?: boolean;
  style?: NativeTextProps["style"];
  children?: ReactNode;
};

/**
 * All text in the app. Variants mirror the iOS text styles and scale with the
 * user's Dynamic Type setting; layouts must never assume a fixed text height.
 */
export function Text({
  variant = "body",
  tone = "primary",
  weight,
  align,
  tabular,
  strike,
  uppercase,
  style,
  ...rest
}: TextProps) {
  const { colors } = useTheme();
  return (
    <NativeText
      // Each variant has its own cap; an explicit prop wins.
      maxFontSizeMultiplier={TYPE_CAP[variant]}
      {...rest}
      style={[
        type[variant],
        { color: colors[TEXT_TONE[tone]] },
        weight ? { fontWeight: weight } : null,
        align ? { textAlign: align } : null,
        tabular || variant.startsWith("figure")
          ? { fontVariant: ["tabular-nums"] }
          : null,
        strike ? { textDecorationLine: "line-through" } : null,
        uppercase ? { textTransform: "uppercase" } : null,
        style,
      ]}
    />
  );
}

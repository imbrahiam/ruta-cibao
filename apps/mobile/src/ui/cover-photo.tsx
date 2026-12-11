import { Image, type ImageContentFit } from "expo-image";
import { type ReactNode, useState } from "react";
import { type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { API_ORIGIN } from "@/lib/config";
import { Icon, type IconName } from "./icon";
import {
  badgeColors,
  PIN_TONES,
  pinTone,
  timing,
  useTheme,
  withAlpha,
} from "./theme";

const HEX = /^#[0-9a-f]{6}$/i;
/** In dark, a category colour washes the card this lightly (as a place with no photo does). */
const DARK_WASH = 0.16;

/** A stored path or a full URL as the address an image loads from. */
export function photoUri(source: string | null | undefined): string | null {
  return source ? new URL(source, `${API_ORIGIN}/`).href : null;
}

/**
 * A photo filling its parent edge to edge, or null when there is none or it
 * failed to load, so the caller draws its own fallback in its place.
 */
export function useCoverPhoto(
  source: string | null | undefined,
  { onLoad }: { onLoad?: () => void } = {},
) {
  const reduced = useReducedMotion();
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const uri = photoUri(source);
  if (!uri || failedUri === uri) return null;

  return (
    <Image
      source={uri}
      recyclingKey={uri}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      cachePolicy="memory-disk"
      transition={reduced ? 0 : timing.image}
      onLoad={onLoad}
      onError={() => setFailedUri(uri)}
      accessible={false}
    />
  );
}

/** White on a map marker, so the badge reads on any basemap. */
const MARKER_BADGE = "#FFFFFF";

/**
 * The "add a photo" cue for a place that has none yet: a small disc with the
 * add-photo glyph in the category's tone and a 1 pt tone hairline. White on
 * map markers (`onMap`), the surface colour elsewhere. Place it yourself at a
 * frame's top-right corner (a marker puts it 4 pt outside the frame).
 */
export function MissingPhotoBadge({
  color,
  size = 16,
  onMap = false,
  style,
}: {
  /** A category's admin colour; it folds onto its pin tone. */
  color?: string | null;
  /** The disc's diameter: 16 on markers, 26 to 32 on page surfaces. */
  size?: number;
  onMap?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, scheme } = useTheme();
  const tone = color && HEX.test(color) ? pinTone(color) : PIN_TONES.slate;
  const ink = onMap ? tone : badgeColors(tone, scheme).ink;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.badge,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderColor: tone,
          backgroundColor: onMap ? MARKER_BADGE : colors.surface,
        },
        style,
      ]}
    >
      <Icon
        name="imagePlus"
        size={Math.round(size * 0.62)}
        color={ink}
        weight="semibold"
      />
    </View>
  );
}

/**
 * What an image slot shows when it has no picture, or when its picture failed
 * to load, never a grey or dark slab. `wash` (place surfaces) is the
 * category's soft wash with its glyph in tone ink; `solid` (map markers) fills
 * the slot with the tone and draws the glyph in white at 0.46 of the slot, an
 * intentional category tile. `missing` adds the add-photo badge at the
 * top-right corner, for a place that has no photo yet.
 */
export function PhotoFallback({
  icon = "image",
  color,
  variant = "wash",
  missing = false,
  glyph,
  badge = 0,
  style,
  children,
}: {
  icon?: IconName;
  /** A category's admin colour; it folds onto its pin tone. */
  color?: string | null;
  variant?: "wash" | "solid";
  missing?: boolean;
  /** The glyph's size; defaults to fit a medium slot (`solid`: 0.46 of it). */
  glyph?: number;
  /** The add-photo badge's size, when `missing`; 0 picks one from `glyph`. */
  badge?: number;
  style?: StyleProp<ViewStyle>;
  /** A line or an action under the glyph, for a slot large enough. */
  children?: ReactNode;
}) {
  const { colors, scheme } = useTheme();
  const tone = color && HEX.test(color) ? pinTone(color) : null;
  const look = tone ? badgeColors(tone, scheme) : null;
  const solid = variant === "solid";
  const [slot, setSlot] = useState(0);
  const size = glyph ?? (solid && slot > 0 ? Math.round(slot * 0.46) : 28);
  const corner = badge || Math.max(22, Math.round(size * 0.75));
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        styles.center,
        { backgroundColor: colors.surface },
        style,
      ]}
      onLayout={
        solid && glyph === undefined
          ? (event) => {
              const { width, height } = event.nativeEvent.layout;
              setSlot(Math.min(width, height));
            }
          : undefined
      }
      {...(children
        ? null
        : ({
            accessibilityElementsHidden: true,
            importantForAccessibility: "no-hide-descendants",
          } as const))}
    >
      {/* The wash sits on an opaque surface so it reads the same over a map. */}
      {!solid && tone && scheme === "dark" ? (
        <View
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.card }]}
        />
      ) : null}
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: solid
              ? (tone ?? PIN_TONES.slate)
              : tone && scheme === "dark"
                ? withAlpha(tone, DARK_WASH)
                : (look?.wash ?? colors.paper3),
          },
        ]}
      />
      <Icon
        name={icon}
        size={size}
        color={solid ? colors.onPin : (look?.ink ?? colors.textSecondary)}
        weight="semibold"
      />
      {children}
      {missing ? (
        <MissingPhotoBadge
          color={color}
          size={corner}
          onMap={solid}
          style={[
            styles.corner,
            {
              top: Math.round(corner / 4),
              right: Math.round(corner / 4),
            },
          ]}
        />
      ) : null}
    </View>
  );
}

/**
 * One image slot: the photo edge to edge, and the `fallback` (a neutral
 * `PhotoFallback` unless given) whenever there is no photo or it fails to
 * load. Size it with `style`; the photo fills it.
 */
export function CoverPhoto({
  source,
  fallback,
  style,
  contentFit = "cover",
  onLoad,
}: {
  source: string | null | undefined;
  fallback?: ReactNode;
  style?: StyleProp<ViewStyle>;
  contentFit?: ImageContentFit;
  onLoad?: () => void;
}) {
  const reduced = useReducedMotion();
  const { colors } = useTheme();
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const uri = photoUri(source);
  const showing = uri && failedUri !== uri ? uri : null;
  return (
    <View
      style={[
        styles.slot,
        showing ? { backgroundColor: colors.paper3 } : null,
        style,
      ]}
    >
      {showing ? null : (fallback ?? <PhotoFallback />)}
      {showing ? (
        <Image
          source={showing}
          recyclingKey={showing}
          style={StyleSheet.absoluteFill}
          contentFit={contentFit}
          cachePolicy="memory-disk"
          transition={reduced ? 0 : timing.image}
          onLoad={onLoad}
          onError={() => setFailedUri(showing)}
          accessible={false}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { overflow: "hidden" },
  center: { alignItems: "center", justifyContent: "center", gap: 12 },
  badge: {
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  corner: { position: "absolute" },
});

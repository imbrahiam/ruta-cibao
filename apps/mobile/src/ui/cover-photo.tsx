import { Image, type ImageContentFit } from "expo-image";
import { type ReactNode, useState } from "react";
import { type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { API_ORIGIN } from "@/lib/config";
import { Icon, type IconName } from "./icon";
import { badgeColors, pinTone, useTheme } from "./theme";

const HEX = /^#[0-9a-f]{6}$/i;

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
      transition={150}
      onLoad={onLoad}
      onError={() => setFailedUri(uri)}
      accessible={false}
    />
  );
}

/**
 * What an image slot shows when it has no picture, or when its picture failed
 * to load: a soft wash (the category's, or a neutral one) with a glyph, never
 * a grey or dark slab. `missing` adds a struck-through camera in the corner,
 * for a place that has no photo yet.
 */
export function PhotoFallback({
  icon = "image",
  color,
  missing = false,
  glyph,
  badge = 0,
  style,
  children,
}: {
  icon?: IconName;
  /** A category's admin colour; it folds onto its pin tone. */
  color?: string | null;
  missing?: boolean;
  /** The glyph's size; defaults to fit a medium slot. */
  glyph?: number;
  /** The camera badge's size, when `missing`; 0 picks one from `glyph`. */
  badge?: number;
  style?: StyleProp<ViewStyle>;
  /** A line or an action under the glyph, for a slot large enough. */
  children?: ReactNode;
}) {
  const { colors, scheme } = useTheme();
  const tone = color && HEX.test(color) ? pinTone(color) : null;
  const look = tone ? badgeColors(tone, scheme) : null;
  const size = glyph ?? 28;
  const corner = badge || Math.max(22, Math.round(size * 0.75));
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        styles.center,
        { backgroundColor: colors.surface },
        style,
      ]}
      {...(children
        ? null
        : ({
            accessibilityElementsHidden: true,
            importantForAccessibility: "no-hide-descendants",
          } as const))}
    >
      {/* The wash sits on an opaque surface so it reads the same over a map. */}
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: look?.wash ?? colors.paper3 },
        ]}
      />
      <Icon
        name={icon}
        size={size}
        color={look?.ink ?? colors.textSecondary}
        weight="semibold"
      />
      {children}
      {missing ? (
        <View
          style={[
            styles.badge,
            {
              width: corner,
              height: corner,
              borderRadius: corner / 2,
              right: Math.round(corner / 4),
              bottom: Math.round(corner / 4),
              backgroundColor: colors.surface,
            },
          ]}
        >
          <Icon
            name="cameraOff"
            size={Math.round(corner * 0.58)}
            color={look?.ink ?? colors.textSecondary}
            weight="semibold"
          />
        </View>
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
          transition={reduced ? 0 : 150}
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
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
});

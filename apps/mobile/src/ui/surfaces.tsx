import {
  GlassContainer,
  GlassView,
  isLiquidGlassAvailable,
} from "expo-glass-effect";
import { type ReactNode, useState } from "react";
import {
  ActivityIndicator,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";
import { useIncreaseContrast, useReduceTransparency } from "./a11y";
import { Icon, type IconName } from "./icon";
import { type Haptic, PressableScale } from "./pressable";
import {
  floating,
  motion,
  type Palette,
  palettes,
  radius,
  raised,
  space,
  useTheme,
} from "./theme";

type CardProps = {
  children: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
  /** The one big card of a screen: roomier and rounder. */
  hero?: boolean;
  /**
   * `paper3` swaps the white card for the quiet grey in light, where the card
   * sits on a sheet (also white) and would not stand out; same as `RowGroup`.
   */
  fill?: "card" | "paper3";
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
};

/** Content on the page: a white card, no border, a faint shadow in light mode. */
export function Card({
  children,
  onPress,
  style,
  padded = true,
  hero = false,
  fill = "card",
  accessibilityLabel,
  accessibilityHint,
  testID,
}: CardProps) {
  const { colors, scheme } = useTheme();
  const soft = fill === "paper3" && scheme === "light";
  const surface = [
    styles.card,
    !soft && raised(scheme),
    {
      backgroundColor: soft ? colors.paper3 : colors.card,
      borderRadius: hero ? radius.hero : radius.card,
      padding: padded ? (hero ? space.gutter : space.md) : 0,
    },
    style,
  ];
  if (!onPress) {
    return (
      <View style={surface} testID={testID}>
        {children}
      </View>
    );
  }
  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      scaleTo={motion.cardPressScale}
      haptic="none"
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      style={surface}
    >
      {children}
    </PressableScale>
  );
}

/** The smallest touch target of an icon button; a smaller disc keeps this reach. */
const TARGET = 44;

type IconButtonVariant =
  /** A quiet slab in the content. */
  | "plain"
  /** A white disc with a shadow, for controls over the map. */
  | "floating"
  /** The ways out (close, back): Liquid Glass on iOS 26, a floating disc elsewhere. */
  | "glass"
  | "filled"
  | "tinted"
  /** Kept for old call sites: a plain glyph in the page's ink, no disc. */
  | "onBrand";

export type IconButtonProps = {
  icon: IconName;
  label: string;
  onPress: () => void;
  variant?: IconButtonVariant;
  /** Diameter of the visible disc; the touch target stays at least 44. */
  size?: number;
  iconColor?: keyof Palette;
  haptic?: Haptic;
  selected?: boolean;
  disabled?: boolean;
  /** Waiting on something it started (a location fix): a spinner in place of the glyph, a second press blocked. */
  loading?: boolean;
  /** Over a photo: a dark tint under a white glyph, in both colour schemes. */
  overPhoto?: boolean;
  /** No shadow: a control inside a native bar, where a shadow clips to a square. */
  flat?: boolean;
  testID?: string;
};

/**
 * Colours over a photo, the same in both schemes (a photo is not themed): the
 * tint and glyph of a control on it, the edge of that control, the caption's
 * white and its softer glyph, and the scrims that let white read on a photo.
 */
export const OVER_PHOTO = {
  tint: "rgba(0,0,0,0.45)",
  glyph: "#FFFFFF",
  edge: "rgba(255,255,255,0.28)",
  text: "#FFFFFF",
  textSoft: "rgba(255,255,255,0.85)",
  /** Under a caption at the photo's bottom. */
  scrimBottom: "linear-gradient(180deg, rgba(0, 0, 0, 0), rgba(0, 0, 0, 0.84))",
  /** Under the clock and the glass buttons at the photo's top. */
  scrimTop:
    "linear-gradient(180deg, rgba(0, 0, 0, 0.5), rgba(0, 0, 0, 0.25) 55%, rgba(0, 0, 0, 0))",
} as const;

/**
 * Colours over the live map, the same in both schemes (the basemap is not the
 * page): the white rim that keeps a face from melting into the tiles.
 */
export const ON_MAP = {
  rim: palettes.light.card,
} as const;

let glassAvailable: boolean | null = null;
function hasLiquidGlass(): boolean {
  glassAvailable ??= isLiquidGlassAvailable();
  return glassAvailable;
}

/**
 * Whether the functional layer is drawn in Liquid Glass: iOS 26 and later,
 * unless the person turned on Reduce Transparency or Increase Contrast.
 * Everywhere else the same controls rest on an opaque `floating` card.
 */
export function useGlass(): boolean {
  const reduceTransparency = useReduceTransparency();
  const contrast = useIncreaseContrast();
  return hasLiquidGlass() && !reduceTransparency && !contrast;
}

/**
 * A round, labelled control. The label is what VoiceOver says. One component
 * for every icon button in the app: only the variant changes.
 */
export function IconButton({
  icon,
  label,
  onPress,
  variant = "plain",
  size = TARGET,
  iconColor,
  haptic = "none",
  selected,
  disabled,
  loading = false,
  overPhoto,
  flat,
  testID,
}: IconButtonProps) {
  const { colors, scheme } = useTheme();
  const glassy = useGlass();
  const onBrand = variant === "onBrand";
  const glyphSize = onBrand ? 22 : Math.round(size * 0.45);
  const photo = overPhoto && variant === "glass";
  const color =
    (photo ? OVER_PHOTO.glyph : undefined) ??
    iconColor ??
    (variant === "filled"
      ? "onAccent"
      : variant === "tinted"
        ? "accentInk"
        : "text");
  const disc = {
    width: size,
    height: size,
    borderRadius: size / 2,
  } as const;
  const glass = variant === "glass" && glassy;
  const lifted = variant === "floating" || (variant === "glass" && !glass);

  const content = loading ? (
    <ActivityIndicator
      color={color in colors ? colors[color as keyof Palette] : color}
    />
  ) : (
    <Icon name={icon} size={glyphSize} color={color} />
  );

  return (
    <PressableScale
      testID={testID}
      onPress={loading ? undefined : onPress}
      disabled={disabled}
      haptic={haptic}
      // Interactive glass answers the touch itself; a scale on top doubles it.
      scaleTo={glass ? 1 : undefined}
      hitSlop={size < TARGET ? Math.ceil((TARGET - size) / 2) : 0}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled, busy: loading }}
      style={[
        styles.round,
        disc,
        lifted && [
          flat ? null : floating(scheme),
          {
            backgroundColor: photo ? OVER_PHOTO.tint : colors.card,
            borderWidth: 1,
            borderColor: photo ? OVER_PHOTO.edge : colors.line,
          },
        ],
        variant === "plain" && { backgroundColor: colors.paper3 },
        variant === "filled" && { backgroundColor: colors.accent },
        variant === "tinted" && { backgroundColor: colors.brandSoft },
        disabled && { opacity: 0.45 },
      ]}
    >
      {glass ? (
        <GlassView
          isInteractive
          colorScheme={scheme}
          glassEffectStyle="regular"
          tintColor={photo ? OVER_PHOTO.tint : undefined}
          style={[styles.round, disc]}
        >
          {content}
        </GlassView>
      ) : (
        content
      )}
    </PressableScale>
  );
}

/**
 * The one back, close and more button, in every header, page and sheet: a 44
 * glass circle with an ink glyph on iOS 26, a floating card disc elsewhere and
 * under Reduce Transparency. No haptic: leaving is navigation.
 */
export function NavButton({
  icon,
  label,
  onPress,
  size = TARGET,
  overPhoto,
  flat,
  testID,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  size?: number;
  overPhoto?: boolean;
  flat?: boolean;
  testID?: string;
}) {
  return (
    <IconButton
      overPhoto={overPhoto}
      flat={flat}
      icon={icon}
      label={label}
      onPress={onPress}
      variant="glass"
      size={size}
      testID={testID}
    />
  );
}

/**
 * A piece of the functional layer over live content (the map's search
 * capsule, its account and locate controls): Liquid Glass that takes its tint
 * from what is under it, or the opaque `floating` card when glass is not
 * available. `interactive` lets the glass answer touches; use it when the
 * surface itself is pressed. Size it with `style`.
 */
export function GlassSurface({
  shape,
  interactive = false,
  style,
  children,
  testID,
}: {
  shape: "capsule" | "circle";
  interactive?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  testID?: string;
}) {
  const { colors, scheme } = useTheme();
  const glass = useGlass();
  const flat = StyleSheet.flatten(style) ?? {};
  const [height, setHeight] = useState(
    typeof flat.height === "number" ? flat.height : 0,
  );
  const rounded = {
    borderRadius:
      shape === "circle" && typeof flat.width === "number"
        ? flat.width / 2
        : height / 2,
    borderCurve: "continuous" as const,
  };
  const measure = (next: number) => {
    if (Math.abs(next - height) > 0.5) setHeight(next);
  };
  if (glass) {
    return (
      <GlassView
        testID={testID}
        isInteractive={interactive}
        colorScheme={scheme}
        glassEffectStyle="regular"
        onLayout={(event) => measure(event.nativeEvent.layout.height)}
        style={[style, rounded]}
      >
        {children}
      </GlassView>
    );
  }
  return (
    <View
      testID={testID}
      onLayout={(event) => measure(event.nativeEvent.layout.height)}
      style={[
        floating(scheme),
        {
          backgroundColor: colors.card,
          borderWidth: 1,
          borderColor: colors.line,
        },
        style,
        rounded,
      ]}
    >
      {children}
    </View>
  );
}

/**
 * Glass pieces that sit together (the map's search row, a control stack):
 * one `GlassContainer` so neighbouring glass blends and morphs as one layer.
 * A plain view where glass is not drawn.
 */
export function GlassGroup({
  spacing,
  style,
  children,
}: {
  /** How close two pieces must be before their glass merges. */
  spacing?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const glass = useGlass();
  if (glass) {
    return (
      <GlassContainer spacing={spacing} style={style}>
        {children}
      </GlassContainer>
    );
  }
  return <View style={style}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    borderCurve: "continuous",
  },
  round: {
    alignItems: "center",
    justifyContent: "center",
  },
});

import { BlurView } from "expo-blur";
import { type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import { useReduceTransparency } from "./a11y";
import { CategoryBadge } from "./category-badge";
import { categoryIcon, Icon, type IconName } from "./icon";
import { PressableScale } from "./pressable";
import { Text } from "./text";
import {
  CONTROL_CAP,
  floating,
  type Palette,
  radius,
  type Scheme,
  space,
  useTheme,
  withAlpha,
} from "./theme";

type ChipProps = {
  label: string;
  selected?: boolean;
  onPress: () => void;
  icon?: IconName;
  /** A colour for the icon; selection never relies on it alone. */
  iconColor?: string;
  /**
   * A category's own colour and icon name: the chip leads with its badge, so it
   * matches the pins. Wins over `icon`.
   */
  category?: { icon: string | null | undefined; color?: string | null };
  /**
   * Over the map: an opaque card pill with a hairline and a light shadow,
   * filled with the primary when picked (pine in light, the pale mint pill
   * in dark, where pine sank into the dark green land), with a trailing close
   * glyph that clears it.
   */
  floating?: boolean;
  /** Kept for old call sites; a chip looks the same on any surface. */
  onBrand?: boolean;
  /** A count beside the label (unread notices), in its own pill. */
  count?: number;
  /** Off: still shown, dimmed and not tappable. */
  disabled?: boolean;
  /** `radio` for one answer of a "pick one" row: read as a radio, with `checked`. */
  role?: "button" | "radio";
  testID?: string;
};

/**
 * A filter or a choice. At rest a grey pill with no border; the pick takes the
 * soft green fill, a 2 pt pine outline, deep green ink and a heavier weight
 * (so the state reads without colour alone; the screen reader hears
 * "selected"). The visible pill is 40 high, the finger still gets 44 points.
 */
export function Chip({
  label,
  selected = false,
  onPress,
  icon,
  iconColor,
  category,
  floating: lifted = false,
  count,
  disabled = false,
  role = "button",
  testID,
}: ChipProps) {
  const { colors, scheme, contrast } = useTheme();

  const foreground = disabled
    ? colors.textTertiary
    : selected
      ? lifted
        ? colors.onPrimary
        : colors.brandDeep
      : colors.text;

  const surface = lifted
    ? {
        backgroundColor: selected ? colors.primary : colors.card,
        borderColor: "transparent",
        ...(selected
          ? null
          : {
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: colors.hairline,
            }),
      }
    : selected
      ? { backgroundColor: colors.brandSoft, borderColor: colors.accentInk }
      : {
          backgroundColor: colors.paper3,
          borderColor: contrast ? colors.line : "transparent",
        };

  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      haptic="selection"
      hitSlop={{ top: 2, bottom: 2 }}
      accessibilityRole={role}
      accessibilityLabel={count ? `${label}, ${count}` : label}
      accessibilityState={
        role === "radio"
          ? { checked: selected, disabled }
          : { selected, disabled }
      }
      style={[
        styles.chip,
        { height: 40, paddingHorizontal: space.md - 2, gap: space.sm },
        surface,
        // No shadow in dark: it reads as the next pill overlapping this one.
        lifted && !selected && scheme === "light" ? chipShadow(scheme) : null,
        disabled && { opacity: 0.6 },
      ]}
    >
      {category ? (
        lifted && selected ? (
          // On the pine pill the tile would be a muddy square: the bare glyph.
          <Icon
            name={categoryIcon(category.icon)}
            size={20}
            color={foreground}
            weight="semibold"
          />
        ) : (
          <CategoryBadge
            icon={category.icon}
            color={category.color}
            size={24}
          />
        )
      ) : icon ? (
        <Icon
          name={icon}
          size={18}
          color={selected ? foreground : (iconColor ?? foreground)}
          weight="semibold"
        />
      ) : null}
      <Text
        variant="callout"
        style={{ color: foreground }}
        weight="600"
        numberOfLines={1}
        maxFontSizeMultiplier={CONTROL_CAP}
      >
        {label}
      </Text>
      {lifted && selected ? (
        <Icon name="close" size={14} color={foreground} weight="semibold" />
      ) : null}
      {count && count > 0 ? (
        <View style={[styles.count, { backgroundColor: colors.accent }]}>
          <Text
            variant="callout"
            tabular
            weight="600"
            style={{ color: colors.onAccent }}
          >
            {count > 99 ? "99+" : count}
          </Text>
        </View>
      ) : null}
    </PressableScale>
  );
}

/** The map's floating shadow, lighter: a chip sits low and in a row of many. */
function chipShadow(scheme: Scheme) {
  const shadow = floating(scheme);
  return {
    ...shadow,
    shadowOpacity: shadow.shadowOpacity / 2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  };
}

const HEX = /^#[0-9a-f]{6}$/i;

export type BadgeTone = "neutral" | "accent" | "success" | "warning" | "danger";

const TONE_INK: Record<BadgeTone, keyof Palette> = {
  neutral: "textTertiary",
  accent: "accentInk",
  success: "successInk",
  warning: "warningInk",
  danger: "dangerInk",
};

type StatusTagProps = {
  label: string;
  /** A named tone, or a colour of your own with `color`. */
  tone?: BadgeTone;
  color?: string;
  /** The state's glyph. Without one the wash and the word say it. */
  icon?: IconName;
  /** The wash's own colour (a `#RRGGBB`), when the tint should not derive from `color`. */
  fill?: string;
  /** Over a photo: a dark frosted capsule, legible in light and dark. */
  solid?: boolean;
  /** Placement only (alignment, margins); the tag draws itself. */
  style?: StyleProp<ViewStyle>;
};

/**
 * Where something stands: its word on a soft wash of the state's colour, with
 * the state's glyph when it has one, so the state is read from the word and
 * never from colour alone.
 */
export function StatusTag({
  label,
  tone = "neutral",
  color,
  icon,
  fill,
  solid = false,
  style,
}: StatusTagProps) {
  const { colors } = useTheme();
  const reduceTransparency = useReduceTransparency();
  const ink = color ?? colors[TONE_INK[tone]];
  // A wash needs a `#RRGGBB` to tint; any other colour falls back to the soft fill.
  const wash = fill ?? (HEX.test(ink) ? withAlpha(ink, 0.14) : colors.paper3);
  return (
    <View
      style={[
        styles.tag,
        solid ? styles.tagSolid : { backgroundColor: wash },
        style,
      ]}
      accessible
      accessibilityLabel={label}
    >
      {solid ? (
        <>
          {reduceTransparency ? null : (
            <BlurView
              intensity={30}
              tint="dark"
              style={StyleSheet.absoluteFill}
            />
          )}
          <View
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: `rgba(0, 0, 0, ${reduceTransparency ? 0.78 : 0.42})`,
              },
            ]}
          />
        </>
      ) : null}
      {icon ? (
        <Icon
          name={icon}
          size={16}
          color={solid ? colors.onStatus : ink}
          weight="semibold"
        />
      ) : null}
      <Text
        variant="callout"
        weight="600"
        numberOfLines={1}
        maxFontSizeMultiplier={CONTROL_CAP}
        // A word on a photo stays white; on a wash it is the page's ink.
        tone={solid ? "onInk" : "primary"}
      >
        {label}
      </Text>
    </View>
  );
}

/** The older name for `StatusTag`. */
export const Badge = StatusTag;

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: radius.pill,
    borderWidth: 2,
  },
  count: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: 7,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  tag: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    height: 30,
    paddingHorizontal: space.sm + 2,
    borderRadius: radius.pill,
    overflow: "hidden",
  },
  tagSolid: {
    borderWidth: 0.75,
    borderColor: "rgba(255, 255, 255, 0.22)",
  },
});

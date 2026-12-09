import { BlurView } from "expo-blur";
import type { LucideIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useReduceTransparency } from "./a11y";
import { CategoryBadge } from "./category-badge";
import { Icon } from "./icon";
import { PressableScale } from "./pressable";
import { Text } from "./text";
import {
  floating,
  type Palette,
  radius,
  space,
  useTheme,
  withAlpha,
} from "./theme";

export type ChipProps = {
  label: string;
  selected?: boolean;
  onPress: () => void;
  icon?: LucideIcon;
  /** A colour for the icon; selection never relies on it alone. */
  iconColor?: string;
  /**
   * A category's own colour and icon name: the chip leads with its badge, so it
   * matches the pins. Wins over `icon`.
   */
  category?: { icon: string | null | undefined; color?: string | null };
  /** Over the map: a white pill with a shadow, filled pine when picked. */
  floating?: boolean;
  /** In a brand header: compact, a lighter green that turns white when picked. */
  onBrand?: boolean;
  /** A count beside the label (unread notices), in its own small pill. */
  count?: number;
  /** Off: still shown, dimmed and not tappable. */
  disabled?: boolean;
  testID?: string;
};

/**
 * A filter or a choice. At rest a card with a hairline; the pick takes the
 * soft green fill, deep green ink and a heavier weight (so the state reads
 * without colour alone; the screen reader hears "selected"). The visible pill
 * is compact, the finger still gets 44 points.
 */
export function Chip({
  label,
  selected = false,
  onPress,
  icon,
  iconColor,
  category,
  floating: lifted = false,
  onBrand = false,
  count,
  disabled = false,
  testID,
}: ChipProps) {
  const { colors, scheme } = useTheme();

  const foreground = disabled
    ? colors.textTertiary
    : onBrand
      ? selected
        ? colors.brand
        : colors.onStatus
      : selected
        ? lifted
          ? colors.onAccent
          : colors.brandDeep
        : colors.text;

  const surface = onBrand
    ? {
        backgroundColor: selected
          ? colors.onStatus
          : withAlpha(colors.onStatus, 0.14),
        borderColor: selected
          ? "transparent"
          : withAlpha(colors.onStatus, 0.18),
      }
    : lifted
      ? selected
        ? { backgroundColor: colors.accent, borderColor: "transparent" }
        : { backgroundColor: colors.card, borderColor: "transparent" }
      : selected
        ? {
            backgroundColor: colors.brandSoft,
            borderColor: withAlpha(colors.brand, 0.24),
          }
        : { backgroundColor: colors.card, borderColor: colors.line };

  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      haptic="selection"
      hitSlop={{ top: onBrand ? 5 : 3, bottom: onBrand ? 5 : 3 }}
      accessibilityRole="button"
      accessibilityLabel={count ? `${label}, ${count}` : label}
      accessibilityState={{ selected, disabled }}
      style={[
        styles.chip,
        {
          height: onBrand ? 34 : 38,
          paddingHorizontal: onBrand ? 12 : 14,
          gap: onBrand ? 5 : 7,
        },
        surface,
        lifted && !selected ? floating(scheme) : null,
        disabled && { opacity: 0.6 },
      ]}
    >
      {category ? (
        <CategoryBadge
          icon={category.icon}
          color={category.color}
          size={22}
          onBrand={onBrand}
        />
      ) : icon ? (
        <Icon
          as={icon}
          size={onBrand ? 15 : 16}
          color={selected || onBrand ? foreground : (iconColor ?? foreground)}
        />
      ) : null}
      <Text
        variant="label"
        style={{ color: foreground }}
        weight={selected ? "600" : "500"}
        numberOfLines={1}
        maxFontSizeMultiplier={1.6}
      >
        {label}
      </Text>
      {count && count > 0 ? (
        <View
          style={[
            styles.count,
            {
              backgroundColor:
                onBrand && !selected ? colors.onStatus : colors.accent,
            },
          ]}
        >
          <Text
            tabular
            weight="700"
            style={[
              styles.countText,
              {
                color: onBrand && !selected ? colors.brand : colors.onAccent,
              },
            ]}
          >
            {count > 99 ? "99+" : count}
          </Text>
        </View>
      ) : null}
    </PressableScale>
  );
}

export type BadgeTone = "neutral" | "accent" | "success" | "warning" | "danger";

const TONE_INK: Record<BadgeTone, keyof Palette> = {
  neutral: "textTertiary",
  accent: "accentInk",
  success: "successInk",
  warning: "warningInk",
  danger: "dangerInk",
};

export type StatusTagProps = {
  label: string;
  /** A named tone, or a colour of your own with `color`. */
  tone?: BadgeTone;
  color?: string;
  /** The state's glyph. Without one the wash and the word say it. */
  icon?: LucideIcon;
  /** Over a photo: a dark frosted capsule, legible in light and dark. */
  solid?: boolean;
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
  solid = false,
}: StatusTagProps) {
  const { colors } = useTheme();
  const reduceTransparency = useReduceTransparency();
  const ink = color ?? colors[TONE_INK[tone]];
  return (
    <View
      style={[
        styles.tag,
        solid ? styles.tagSolid : { backgroundColor: withAlpha(ink, 0.13) },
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
          as={icon}
          size={13}
          color={solid ? colors.onStatus : ink}
          strokeWidth={2.4}
        />
      ) : null}
      <Text
        variant="caption"
        weight="600"
        numberOfLines={1}
        // A word on a photo stays white; on a wash it is the page's ink.
        tone={solid ? "onInk" : "primary"}
      >
        {label}
      </Text>
    </View>
  );
}

/** The older name for `StatusTag`. */
export function Badge(props: StatusTagProps) {
  return <StatusTag {...props} />;
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  count: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  countText: { fontSize: 12, lineHeight: 16 },
  tag: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    height: 26,
    paddingHorizontal: space.sm + 2,
    borderRadius: radius.pill,
    overflow: "hidden",
  },
  tagSolid: {
    borderWidth: 0.75,
    borderColor: "rgba(255, 255, 255, 0.22)",
  },
});

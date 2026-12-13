import { Image } from "expo-image";
import {
  type DimensionValue,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";
import { categoryIcon, Icon } from "./icon";
import { badgeColors, pinTone, useTheme, withAlpha } from "./theme";

const HEX = /^#[0-9a-f]{6}$/i;
/** In dark, a category colour washes the card this lightly, over the card. */
const DARK_WASH = 0.16;

/**
 * The little 3D models drawn for kinds of places, bundled so they show with
 * no network. They are the project's own pictures, the same files the web
 * serves from `public/models`: 256 px square on a clear background, so draw
 * them at 96 pt or less. Keyed by a category's stored icon name, as the web
 * picks them (`categoryModel`).
 */
const MODELS: Record<string, number> = {
  waves: require("../../assets/images/models/swimming.webp"),
  cross: require("../../assets/images/models/medical.webp"),
  hospital: require("../../assets/images/models/medical.webp"),
  "graduation-cap": require("../../assets/images/models/school.webp"),
  landmark: require("../../assets/images/models/civic.webp"),
  trees: require("../../assets/images/models/park.webp"),
  bus: require("../../assets/images/models/bus.webp"),
  trophy: require("../../assets/images/models/sports.webp"),
  church: require("../../assets/images/models/church.webp"),
  wheat: require("../../assets/images/models/farm.webp"),
  "shopping-basket": require("../../assets/images/models/market.webp"),
  store: require("../../assets/images/models/store.webp"),
  utensils: require("../../assets/images/models/food.webp"),
  "bed-double": require("../../assets/images/models/lodging.webp"),
  bed: require("../../assets/images/models/lodging.webp"),
  pill: require("../../assets/images/models/pharmacy.webp"),
  fuel: require("../../assets/images/models/fuel.webp"),
  "building-2": require("../../assets/images/models/buildings.webp"),
  wrench: require("../../assets/images/models/repair.webp"),
  car: require("../../assets/images/models/car.webp"),
  coffee: require("../../assets/images/models/coffee.webp"),
  footprints: require("../../assets/images/models/hiker.webp"),
  bike: require("../../assets/images/models/bike.webp"),
  mountain: require("../../assets/images/models/adventure.webp"),
  droplets: require("../../assets/images/models/water.webp"),
  route: require("../../assets/images/models/road.webp"),
  "trash-2": require("../../assets/images/models/trash.webp"),
  lightbulb: require("../../assets/images/models/bulb.webp"),
};

function useKindLook(color: string | null | undefined) {
  const { colors, scheme } = useTheme();
  const tone = color && HEX.test(color) ? pinTone(color) : null;
  const look = tone ? badgeColors(tone, scheme) : null;
  return {
    // Opaque under the wash, so it reads the same over a map or a shadow.
    base: scheme === "dark" ? colors.card : colors.surface,
    wash:
      tone && scheme === "dark"
        ? withAlpha(tone, DARK_WASH)
        : (look?.wash ?? colors.paper3),
    ink: look?.ink ?? colors.textSecondary,
  };
}

/** A kind's soft wash filling its parent, under whatever is drawn on it. */
export function KindWash({ color }: { color?: string | null }) {
  const look = useKindLook(color);
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: look.base }]}
    >
      <View style={[StyleSheet.absoluteFill, { backgroundColor: look.wash }]} />
    </View>
  );
}

/**
 * A kind's model at a size, decorative: the label beside it says what it is.
 * An icon without a model keeps its glyph, in the tone's ink.
 */
export function CategoryModel({
  icon,
  color,
  size,
  glyph = 28,
}: {
  /** The category's stored icon name. */
  icon: string | null | undefined;
  /** A category's admin colour, or a pin tone: the glyph's ink. */
  color?: string | null;
  size: DimensionValue;
  /** The glyph's size when the icon has no model. */
  glyph?: number;
}) {
  const look = useKindLook(color);
  const model = icon ? MODELS[icon] : undefined;
  return model ? (
    <Image
      source={model}
      contentFit="contain"
      accessible={false}
      style={{ width: size, height: size }}
    />
  ) : (
    <Icon
      name={categoryIcon(icon)}
      size={glyph}
      color={look.ink}
      weight="semibold"
    />
  );
}

/**
 * What an image slot shows for a kind when there is no photo of a real place
 * to put there: the kind's model on a soft wash of its colour, filling the
 * parent. It is a drawing of the kind, never a photo passed off as the place.
 */
export function ModelSlot({
  icon,
  color,
  portion = 0.68,
  glyph,
  style,
}: {
  icon: string | null | undefined;
  color?: string | null;
  /** How much of the slot's shorter side the model takes. */
  portion?: number;
  glyph?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, styles.center, style]}
    >
      <KindWash color={color} />
      <CategoryModel
        icon={icon}
        color={color}
        size={`${Math.round(portion * 100)}%`}
        glyph={glyph}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
});

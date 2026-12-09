import {
  BadgeCheck,
  Footprints,
  Leaf,
  MapPin,
  MessageCircle,
  MessagesSquare,
  Utensils,
} from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { BrandMark } from "@/ui/brand";
import { Icon } from "@/ui/icon";
import { curve, useTheme, withAlpha } from "@/ui/theme";

const STAGE = { width: 190, height: 150 } as const;

/** Step 1: the mark. */
export function HelloStage() {
  return (
    <View style={styles.stage}>
      <BrandMark size={96} />
    </View>
  );
}

/** Step 2: a walker between the two things Discover is for. */
export function DiscoverStage() {
  const { colors } = useTheme();
  return (
    <View style={styles.stage}>
      <Icon as={Footprints} size={72} color={colors.brand} strokeWidth={1.25} />
      <View
        style={[
          styles.at,
          { transform: [{ translateX: -62 }, { translateY: 34 }] },
        ]}
      >
        <Icon as={Utensils} size={26} color={colors.textTertiary} />
      </View>
      <View
        style={[
          styles.at,
          { transform: [{ translateX: 62 }, { translateY: -34 }] },
        ]}
      >
        <Icon as={Leaf} size={26} color={colors.brandDeep} />
      </View>
    </View>
  );
}

/** Step 3: a neighbour's question, the ayuntamiento's answer and a seal. */
export function CommunityStage() {
  const { colors } = useTheme();
  return (
    <View style={styles.stage}>
      <View
        style={[
          styles.at,
          { transform: [{ translateX: -18 }, { translateY: 4 }] },
        ]}
      >
        <Icon
          as={MessageCircle}
          size={64}
          color={withAlpha(colors.brand, 0.3)}
          fill={withAlpha(colors.brand, 0.14)}
          strokeWidth={1.25}
        />
      </View>
      <View
        style={[
          styles.at,
          { transform: [{ translateX: 10 }, { translateY: -4 }] },
        ]}
      >
        <Icon
          as={MessagesSquare}
          size={72}
          color={colors.brand}
          strokeWidth={1.25}
        />
      </View>
      <View
        style={[
          styles.at,
          { transform: [{ translateX: 52 }, { translateY: -44 }] },
        ]}
      >
        <Icon as={BadgeCheck} size={28} color={colors.successInk} />
      </View>
    </View>
  );
}

/** Step 4: a pin with rings going out from where it stands. */
export function BeaconStage() {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  return (
    <View style={[styles.stage, styles.beacon]}>
      {[0, 1, 2].map((ring) => (
        <Animated.View
          key={ring}
          style={[
            styles.ring,
            {
              width: 64 + ring * 46,
              height: 20 + ring * 15,
              borderColor: withAlpha(colors.brand, 0.26),
              bottom: 2 - ring * 7,
              opacity: reduced ? 0.5 : undefined,
            },
            reduced
              ? null
              : {
                  animationName: {
                    from: { opacity: 0.9, transform: [{ scale: 0.9 }] },
                    to: { opacity: 0.18, transform: [{ scale: 1.08 }] },
                  },
                  animationDuration: "1800ms",
                  animationDelay: `${ring * 220}ms`,
                  animationDirection: "alternate",
                  animationIterationCount: "infinite",
                  animationTimingFunction: curve.inOut,
                },
          ]}
        />
      ))}
      <Icon as={MapPin} size={82} color={colors.brand} strokeWidth={1.25} />
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    width: STAGE.width,
    height: STAGE.height,
    alignItems: "center",
    justifyContent: "center",
  },
  at: { position: "absolute" },
  beacon: { justifyContent: "flex-end", paddingBottom: 18 },
  ring: { position: "absolute", borderRadius: 999, borderWidth: 1.2 },
});

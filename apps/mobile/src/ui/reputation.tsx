import type { ReputationOutput } from "@ruta/contracts";
import { StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Icon, type IconName } from "./icon";
import { badgeColors, useTheme } from "./theme";

export type RankId = ReputationOutput["rank"];
export type BadgeId = ReputationOutput["badges"][number]["id"];

/**
 * Each rank has its own emblem and colour, so the level never borrows the
 * verification's check: a house for the neighbour, binoculars for the
 * explorer, a compass for the guide and a crown for the legend.
 */
const RANKS: Record<RankId, { icon: IconName; tint: string }> = {
  vecino: { icon: "house", tint: "#C0623A" },
  explorador: { icon: "binoculars", tint: "#A9740F" },
  guia: { icon: "compass", tint: "#28594A" },
  leyenda: { icon: "crown", tint: "#6A4A9E" },
};

/** A rank's emblem: its glyph on its colour, with a ring when it sits on something. */
export function RankEmblem({
  rank,
  size = 40,
  reached = true,
  ring = false,
}: {
  rank: RankId;
  size?: number;
  /** Ranks not reached yet rest as an empty outline. */
  reached?: boolean;
  ring?: boolean;
}) {
  const { colors, scheme } = useTheme();
  const { icon, tint } = RANKS[rank];
  // Solid on paper; on dark the colour lifts to a soft wash with its ink, so it keeps its contrast.
  const look = badgeColors(tint, scheme);
  const solid = scheme === "light";
  return (
    <View
      style={[
        styles.center,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: reached
            ? solid
              ? tint
              : look.wash
            : colors.background,
        },
        !reached && {
          borderWidth: 2,
          borderColor: colors.textDisabled,
        },
        ring && {
          borderWidth: size * 0.09,
          borderColor: colors.card,
        },
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Icon
        name={icon}
        size={Math.round(size * 0.46)}
        color={
          reached ? (solid ? colors.onStatus : look.ink) : colors.textDisabled
        }
      />
    </View>
  );
}

const BADGE_GLYPHS: Record<BadgeId, IconName> = {
  firstContribution: "sparkles",
  traveller: "book",
  threeTowns: "map",
  watchful: "eye",
  civicVoice: "megaphone",
  roadWatch: "trafficCone",
  host: "users",
};

/** A scalloped seal: twelve soft bumps around a circle, on a 100 grid. */
const SEAL_PATH = (() => {
  const bumps = 12;
  const depth = 0.075;
  const steps = 240;
  const points: string[] = [];
  for (let step = 0; step <= steps; step += 1) {
    const angle = (step / steps) * 2 * Math.PI;
    const r = 50 * (1 - depth + depth * Math.cos(bumps * angle));
    const x = 50 + r * Math.cos(angle);
    const y = 50 + r * Math.sin(angle);
    points.push(`${step === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  return `${points.join(" ")} Z`;
})();

/**
 * A badge as a seal: pine with a white glyph once earned, a quiet grey seal
 * until then. Earned or not is said in words by the screen that shows it,
 * never by colour alone.
 */
export function BadgeSeal({
  id,
  earned,
  size = 64,
}: {
  id: BadgeId;
  earned: boolean;
  size?: number;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[styles.center, { width: size, height: size }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        style={StyleSheet.absoluteFill}
      >
        <Path d={SEAL_PATH} fill={earned ? colors.accent : colors.paper3} />
      </Svg>
      <Icon
        name={BADGE_GLYPHS[id]}
        size={Math.round(size * 0.38)}
        color={earned ? colors.onAccent : colors.textSecondary}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
});

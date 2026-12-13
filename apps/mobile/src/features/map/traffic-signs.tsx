import { StyleSheet, View } from "react-native";
import { Icon, type IconName } from "@/ui/icon";
import { badgeColors, PIN_TONES, useTheme } from "@/ui/theme";

/**
 * What a road notice is, drawn with the system's own symbols (SF Symbols on
 * iOS, Material Symbols on Android) in the colour of how serious it is: red
 * for a road that is closed or blocked, amber for a hazard, blue for water
 * and the police. A category outside this set reads as a hazard.
 */
export type TrafficSignKind =
  | "barricade"
  | "cone"
  | "pothole"
  | "hazard"
  | "flood"
  | "cars"
  | "crash"
  | "police";

/** From a traffic category's name and icon, as the API gives them. First match wins. */
export function trafficSignKind(
  categoryName: string,
  icon: string | null | undefined,
): TrafficSignKind {
  const key = `${categoryName} ${icon ?? ""}`.toLowerCase();
  const has = (...words: string[]) => words.some((word) => key.includes(word));
  if (has("bloque", "cerrad", "octagon", "closed")) return "barricade";
  if (has("carril", "cone", "lane")) return "cone";
  if (has("hoyo", "bache", "pothole")) return "pothole";
  if (has("inund", "lluvia", "rain", "flood", "water")) return "flood";
  if (has("tapón", "tapon", "lento", "slow", "traffic")) return "cars";
  if (has("choque", "accidente", "crash")) return "crash";
  if (has("polic", "amet", "police")) return "police";
  return "hazard";
}

const SIGNS = {
  barricade: { icon: "octagonX", tone: PIN_TONES.blocked },
  cone: { icon: "trafficCone", tone: PIN_TONES.blocked },
  crash: { icon: "crash", tone: PIN_TONES.blocked },
  flood: { icon: "flood", tone: PIN_TONES.sky },
  police: { icon: "police", tone: PIN_TONES.sky },
  pothole: { icon: "pothole", tone: PIN_TONES.caution },
  hazard: { icon: "warning", tone: PIN_TONES.caution },
  cars: { icon: "trafficJam", tone: PIN_TONES.caution },
} satisfies Record<TrafficSignKind, { icon: IconName; tone: string }>;

/** The colour of a notice's stretch of road on the map. */
export function signLineColor(kind: TrafficSignKind): string {
  return SIGNS[kind].tone;
}

/** A closed road's stretch is drawn as a barrier, with a marker at either end. */
export function signStriped(kind: TrafficSignKind): boolean {
  return kind === "barricade" || kind === "cone";
}

const WHITE = "#FFFFFF";

/**
 * The notice's symbol alone, in its own colour (lifted in dark so it reads on
 * a dark surface), for a button or a line of text. Decorative: the label next
 * to it names the notice.
 */
export function TrafficSign({
  kind,
  size,
  color,
}: {
  kind: TrafficSignKind;
  size: number;
  /** The glyph's ink; the notice's own colour when left out. */
  color?: string;
}) {
  const { scheme } = useTheme();
  const { icon, tone } = SIGNS[kind];
  return (
    <Icon
      name={icon}
      size={size}
      color={color ?? badgeColors(tone, scheme).ink}
      weight="semibold"
      filled
    />
  );
}

/**
 * The symbol on a soft tile of its colour, the way a category's badge is
 * drawn: a sheet's heading, a row in a list. Decorative: the title or label
 * next to it names the notice.
 */
export function TrafficBadge({
  kind,
  size,
  shape = "disc",
}: {
  kind: TrafficSignKind;
  size: number;
  /** `tile` is the rounded square a category's badge draws, for rows that list both. */
  shape?: "disc" | "tile";
}) {
  const { scheme } = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.badge,
        {
          width: size,
          height: size,
          borderRadius: shape === "tile" ? size * 0.3 : size / 2,
          backgroundColor: badgeColors(SIGNS[kind].tone, scheme).wash,
        },
      ]}
    >
      <TrafficSign kind={kind} size={Math.round(size * 0.5)} />
    </View>
  );
}

/** The marker's tile, in points: smaller than a place's, so notices never crowd them. */
const TRAFFIC_MARKER = { size: 36, rim: 2.5, pad: 6 } as const;
/** The marker view's whole frame, with room for the shadow and the selection ring. */
export const TRAFFIC_MARKER_SIZE = {
  width: TRAFFIC_MARKER.size + TRAFFIC_MARKER.pad * 2,
  height: TRAFFIC_MARKER.size + TRAFFIC_MARKER.pad * 2,
} as const;
/** A notice has no pointer: its tile sits centred on its spot. */
export const TRAFFIC_GROUND = {
  x: TRAFFIC_MARKER_SIZE.width / 2,
  y: TRAFFIC_MARKER_SIZE.height / 2,
} as const;
/** How far a road notice's tile reaches from its point. */
export const TRAFFIC_REACH = TRAFFIC_MARKER_SIZE.width / 2;

/** The selected marker's ring, as wide as a selected place's. */
const SELECTED_RING = 2.5;

/**
 * A notice on the map, in the same shape as a place: its symbol in white on
 * a rounded tile of its colour with a white rim, centred on its spot, no
 * pointer. Selected, it gains
 * the primary ring a selected place has, right outside the rim (drawn in the
 * shadow room, so nothing moves). A plain view; the map snapshots it.
 */
export function TrafficMarker({
  kind,
  selected = false,
}: {
  kind: TrafficSignKind;
  selected?: boolean;
}) {
  const { colors } = useTheme();
  const { size, rim, pad } = TRAFFIC_MARKER;
  const corner = Math.round(size * 0.3);
  return (
    <View
      pointerEvents="none"
      style={{ padding: pad, alignItems: "center" }}
      collapsable={false}
    >
      {selected ? (
        <View
          style={[
            styles.selectedRing,
            {
              top: pad - SELECTED_RING,
              width: size + SELECTED_RING * 2,
              height: size + SELECTED_RING * 2,
              borderRadius: corner + SELECTED_RING,
              borderColor: colors.accentInk,
            },
          ]}
        />
      ) : null}
      <View
        style={[
          styles.markerTile,
          { width: size, height: size, borderRadius: corner, padding: rim },
        ]}
      >
        <View
          style={[
            styles.markerFace,
            {
              borderRadius: Math.max(corner - rim, 2),
              backgroundColor: SIGNS[kind].tone,
            },
          ]}
        >
          <TrafficSign
            kind={kind}
            size={Math.round(size * 0.5)}
            color={WHITE}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignItems: "center", justifyContent: "center" },
  markerTile: {
    backgroundColor: WHITE,
    borderCurve: "continuous",
    shadowColor: "#000000",
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  markerFace: {
    flex: 1,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  selectedRing: {
    position: "absolute",
    borderWidth: SELECTED_RING,
    borderCurve: "continuous",
  },
});

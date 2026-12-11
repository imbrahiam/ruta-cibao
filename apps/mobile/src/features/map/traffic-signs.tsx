import type { JSX } from "react";
import { StyleSheet, View } from "react-native";
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  Path,
  Polygon,
  Rect,
} from "react-native-svg";

/**
 * What a road notice is, as an illustrated sign drawn in code (the way
 * navigation apps show reports): a striped barricade for a closed road, a cone
 * for a blocked lane, the hazard triangle, a rain cloud for floods, cars for
 * slow traffic, and the rest of the set ready for new categories. Ported from
 * the native `TrafficSign.swift`, on the same 100 × 100 grid.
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

const RED_SIGN = { line: "#D7352B", wash: "#F9C3B6" };
const YELLOW_SIGN = { line: "#E39A0C", wash: "#F9E0A6" };
const SIGN_COLORS = {
  barricade: RED_SIGN,
  cone: RED_SIGN,
  crash: RED_SIGN,
  flood: { line: "#2F6C96", wash: "#C7DDEE" },
  police: { line: "#3B5BA8", wash: "#CFD9F2" },
  pothole: YELLOW_SIGN,
  hazard: YELLOW_SIGN,
  cars: YELLOW_SIGN,
} satisfies Record<TrafficSignKind, { line: string; wash: string }>;

export function signLineColor(kind: TrafficSignKind): string {
  return SIGN_COLORS[kind].line;
}

/** A closed road's stretch is drawn as a barrier, with a marker at either end. */
export function signStriped(kind: TrafficSignKind): boolean {
  return kind === "barricade" || kind === "cone";
}

const INK = "#2B2B2E";
const RED = "#E2402F";
const ORANGE = "#F2812B";
const YELLOW = "#F7C51E";
const BLUE = "#2F7FD0";
const NAVY = "#2D4B9A";
const GREY = "#A3A9AF";
const WHITE = "#FFFFFF";

const line = {
  stroke: INK,
  strokeWidth: 5,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

function Barricade() {
  const stripes: string[] = [];
  for (let x = -20; x <= 100; x += 22) {
    stripes.push(`${x},50 ${x + 11},50 ${x + 25},22 ${x + 14},22`);
  }
  return (
    <>
      <Defs>
        <ClipPath id="board">
          <Rect x={8} y={22} width={84} height={28} rx={5} />
        </ClipPath>
      </Defs>
      {[26, 74].map((x) => (
        <Rect
          key={x}
          x={x - 4}
          y={46}
          width={8}
          height={40}
          fill={GREY}
          {...line}
        />
      ))}
      <Rect x={8} y={22} width={84} height={28} rx={5} fill={WHITE} />
      <G clipPath="url(#board)">
        {stripes.map((points) => (
          <Polygon key={points} points={points} fill={RED} />
        ))}
      </G>
      <Rect x={8} y={22} width={84} height={28} rx={5} fill="none" {...line} />
    </>
  );
}

function Cone() {
  const body = "42,10 58,10 76,80 24,80";
  return (
    <>
      <Defs>
        <ClipPath id="cone">
          <Polygon points={body} />
        </ClipPath>
      </Defs>
      <Polygon points={body} fill={ORANGE} />
      <G clipPath="url(#cone)">
        <Rect x={0} y={32} width={100} height={11} fill={WHITE} />
        <Rect x={0} y={56} width={100} height={11} fill={WHITE} />
      </G>
      <Polygon points={body} fill="none" {...line} />
      <Rect
        x={14}
        y={80}
        width={72}
        height={10}
        rx={3}
        fill={ORANGE}
        {...line}
      />
    </>
  );
}

function Hazard() {
  return (
    <>
      <Polygon
        points="50,10 92,84 8,84"
        fill={YELLOW}
        {...line}
        strokeWidth={6}
      />
      <Rect x={45} y={34} width={10} height={28} rx={5} fill={INK} />
      <Circle cx={50} cy={72.5} r={5.5} fill={INK} />
    </>
  );
}

/** A stretch of road seen ahead, its centre line, and a hole broken into it. */
function Pothole() {
  const road = "36,12 64,12 92,88 8,88";
  return (
    <>
      <Defs>
        <ClipPath id="road">
          <Polygon points={road} />
        </ClipPath>
      </Defs>
      <Polygon points={road} fill="#6E747B" />
      <G clipPath="url(#road)">
        {[
          [14, 10],
          [34, 13],
          [58, 16],
        ].map(([y = 0, h = 0]) => (
          <Rect key={y} x={47.5} y={y} width={5} height={h} fill={YELLOW} />
        ))}
      </G>
      <Polygon points={road} fill="none" {...line} />
      <Ellipse
        cx={44}
        cy={67}
        rx={22}
        ry={11}
        fill="#9EA4AA"
        stroke={INK}
        strokeWidth={4}
      />
      <Ellipse cx={44} cy={68} rx={16} ry={7} fill={INK} />
    </>
  );
}

/** Stroked wide, then filled again, so only the outer edge of the outline shows. */
function Cloud() {
  const shapes = (props: object) => (
    <>
      <Ellipse cx={27} cy={45} rx={17} ry={15} {...props} />
      <Ellipse cx={49} cy={34} rx={21} ry={20} {...props} />
      <Ellipse cx={72} cy={44} rx={18} ry={16} {...props} />
      <Rect x={20} y={40} width={62} height={20} rx={10} {...props} />
    </>
  );
  return (
    <>
      {shapes({
        fill: INK,
        stroke: INK,
        strokeWidth: 10,
        strokeLinejoin: "round",
      })}
      {shapes({ fill: "#D3D8DE" })}
      {[
        [30, 70],
        [50, 74],
        [70, 70],
      ].map(([x = 0, y = 0]) => (
        <Path
          key={x}
          d={`M${x} ${y} L${x - 6} ${y + 16}`}
          stroke={BLUE}
          strokeWidth={7}
          strokeLinecap="round"
        />
      ))}
    </>
  );
}

function Car({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <>
      <Polygon
        points={`${x + 8},${y + 13} ${x + 14},${y} ${x + 32},${y} ${x + 38},${y + 13}`}
        fill="#CFE3F2"
        {...line}
      />
      <Rect
        x={x}
        y={y + 12}
        width={46}
        height={18}
        rx={6}
        fill={color}
        {...line}
      />
      {[x + 6, x + 30].map((wx) => (
        <Circle key={wx} cx={wx + 5.5} cy={y + 29.5} r={5.5} fill={INK} />
      ))}
    </>
  );
}

function Cars() {
  return (
    <>
      <Car x={46} y={14} color={YELLOW} />
      <Car x={28} y={36} color={ORANGE} />
      <Car x={8} y={58} color={RED} />
    </>
  );
}

function Crash() {
  const burst = Array.from({ length: 16 }, (_, index) => {
    const angle = (index * Math.PI) / 8 - Math.PI / 2;
    const radius = index % 2 === 0 ? 26 : 13;
    return `${50 + Math.cos(angle) * radius},${34 + Math.sin(angle) * radius}`;
  }).join(" ");
  return (
    <>
      <Car x={2} y={48} color={BLUE} />
      <Car x={52} y={48} color="#2FA36B" />
      <Polygon points={burst} fill={YELLOW} {...line} />
    </>
  );
}

function Police() {
  return (
    <>
      <Circle cx={50} cy={62} r={26} fill="#C98B5E" {...line} />
      <Path d="M18 46 Q50 4 82 46 Z" fill={NAVY} {...line} />
      <Rect x={16} y={43} width={68} height={9} rx={4} fill={INK} />
      <Circle cx={50} cy={30} r={6} fill={YELLOW} />
      {[41, 59].map((cx) => (
        <Circle key={cx} cx={cx} cy={63} r={3} fill={INK} />
      ))}
      <Path
        d="M40 74 Q50 82 60 74"
        fill="none"
        stroke={INK}
        strokeWidth={4}
        strokeLinecap="round"
      />
    </>
  );
}

const ART: Record<TrafficSignKind, () => JSX.Element> = {
  barricade: Barricade,
  cone: Cone,
  pothole: Pothole,
  hazard: Hazard,
  flood: Cloud,
  cars: Cars,
  crash: Crash,
  police: Police,
};

/** The illustrated sign alone, for a grid of report kinds or a sheet's heading. */
export function TrafficSign({
  kind,
  size,
}: {
  kind: TrafficSignKind;
  size: number;
}) {
  const Art = ART[kind];
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Art />
    </Svg>
  );
}

/** The sign on its soft round disc, as a sheet's heading or a report grid shows it. */
export function TrafficBadge({
  kind,
  size,
}: {
  kind: TrafficSignKind;
  size: number;
}) {
  return (
    <View
      style={[
        styles.badge,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: SIGN_COLORS[kind].wash,
        },
      ]}
    >
      <TrafficSign kind={kind} size={size * 0.66} />
    </View>
  );
}

/** The marker's disc and its point, in points. */
const TRAFFIC_MARKER = { diameter: 30, tip: 5, pad: 7 } as const;
/**
 * The point's two sides, drawn like the disc's shadow: a white point alone
 * vanishes on the light basemap, and the eye then reads the disc's bottom,
 * 4 to 6 pt above the road, as where the notice stands.
 */
const TIP_EDGE = "rgba(0, 0, 0, 0.28)";
/** The marker view's whole frame, shadow room included. */
export const TRAFFIC_MARKER_SIZE = {
  width: TRAFFIC_MARKER.diameter + TRAFFIC_MARKER.pad * 2,
  height:
    TRAFFIC_MARKER.diameter + TRAFFIC_MARKER.tip - 1 + TRAFFIC_MARKER.pad * 2,
} as const;
/** Where the point touches the road, from the view's top left. */
export const TRAFFIC_GROUND = {
  x: TRAFFIC_MARKER_SIZE.width / 2,
  y: TRAFFIC_MARKER_SIZE.height - TRAFFIC_MARKER.pad,
} as const;
/** From the point up to the sign's centre. */
export const TRAFFIC_STANDING =
  TRAFFIC_GROUND.y - (TRAFFIC_MARKER.pad + TRAFFIC_MARKER.diameter / 2);

/**
 * A notice on the map: its sign in a round marker with a white ring and a
 * short point that stands on the road. A plain view; the map snapshots it.
 */
export function TrafficMarker({
  kind,
  selected = false,
}: {
  kind: TrafficSignKind;
  selected?: boolean;
}) {
  const { diameter, tip, pad } = TRAFFIC_MARKER;
  const pothole = kind === "pothole";
  return (
    <View
      pointerEvents="none"
      style={{ padding: pad, alignItems: "center" }}
      collapsable={false}
    >
      <View
        style={[
          styles.markerDisc,
          {
            width: diameter,
            height: diameter,
            borderRadius: diameter / 2,
            shadowOpacity: selected ? 0.32 : 0.24,
          },
        ]}
      >
        <View
          style={[
            StyleSheet.absoluteFill,
            styles.markerWash,
            {
              borderRadius: diameter / 2,
              backgroundColor: SIGN_COLORS[kind].wash,
            },
          ]}
        />
        <View style={pothole ? styles.potholeLift : null}>
          <TrafficSign kind={kind} size={diameter * (pothole ? 0.57 : 0.66)} />
        </View>
      </View>
      <Svg width={8} height={tip} style={styles.tip}>
        <Polygon points={`0,0 8,0 4,${tip}`} fill={WHITE} />
        <Path
          d={`M0.5 0 L4 ${tip - 0.5} L7.5 0`}
          stroke={TIP_EDGE}
          strokeWidth={1}
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignItems: "center", justifyContent: "center" },
  markerDisc: {
    backgroundColor: WHITE,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000000",
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  markerWash: { margin: 2.5 },
  potholeLift: { transform: [{ translateY: -0.5 }] },
  tip: { marginTop: -1 },
});

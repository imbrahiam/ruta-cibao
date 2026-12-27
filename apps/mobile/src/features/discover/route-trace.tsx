import { useMemo } from "react";
import Svg, { Circle, Polyline } from "react-native-svg";
import { useTheme } from "@/ui/theme";
import { fitPath } from "./trace";

/**
 * A route's own shape, drawn small: the line it follows on the map fitted to
 * the frame, a ring where it starts and a filled mark where it ends.
 */
export function RouteTrace({
  path,
  width,
  height,
  color,
}: {
  /** Longitude and latitude of each vertex. */
  path: ReadonlyArray<{ lng: number; lat: number }>;
  width: number;
  height: number;
  color: string;
}) {
  const { colors } = useTheme();
  const line = useMemo(
    () =>
      fitPath(
        path.map((point) => ({ x: point.lng, y: point.lat })),
        { x: 6, y: 6, width: width - 12, height: height - 12 },
      ),
    [path, width, height],
  );
  const start = line[0];
  const end = line[line.length - 1];
  return (
    <Svg
      width={width}
      height={height}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {start && end ? (
        <>
          <Polyline
            points={line.map((point) => `${point.x},${point.y}`).join(" ")}
            fill="none"
            stroke={color}
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Circle
            cx={start.x}
            cy={start.y}
            r={4.25}
            fill={colors.card}
            stroke={color}
            strokeWidth={2.5}
          />
          <Circle cx={end.x} cy={end.y} r={6} fill={color} />
        </>
      ) : null}
    </Svg>
  );
}

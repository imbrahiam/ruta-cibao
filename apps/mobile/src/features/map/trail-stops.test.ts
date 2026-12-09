import { describe, expect, test } from "bun:test";
import { metres, TrailPath } from "./trail-path";
import { type TrailPlace, trailStops } from "./trail-stops";

const LAT = 19.47;
const WEST = -71.35;
const PER_LNG = 111_320 * Math.cos((LAT * Math.PI) / 180);

/** A point `along` metres east of the route's start and `offset` metres north of it. */
function at(along: number, offset = 0) {
  return { lng: WEST + along / PER_LNG, lat: LAT + offset / 110_540 };
}

const route = { id: "r1", path: [at(0), at(1000), at(2000)] };

function place(
  id: string,
  along: number,
  offset: number,
  categoryId = "comedor",
): TrailPlace {
  return {
    id,
    name: `Place ${id}`,
    categoryId,
    icon: "utensils",
    color: "#B5523B",
    ...at(along, offset),
  };
}

describe("TrailPath", () => {
  test("measures and projects along a straight path", () => {
    const path = new TrailPath(route.path);
    expect(path.length).toBeCloseTo(2000, -1);
    const projected = path.project(at(700, 50));
    expect(projected.along).toBeCloseTo(700, -1);
    expect(projected.offset).toBeCloseTo(50, 0);
  });

  test("cuts alternating pieces for a barrier", () => {
    const pieces = new TrailPath(route.path).alternate(100);
    expect(pieces.length).toBe(10);
    const first = pieces[0] ?? [];
    expect(
      metres(first[0] ?? at(0), first[first.length - 1] ?? at(0)),
    ).toBeCloseTo(100, -1);
  });
});

describe("trailStops", () => {
  test("a path of fewer than two points has no stops", () => {
    expect(trailStops({ id: "x", path: [at(0)] }, [])).toEqual([]);
  });

  test("an empty route still has its two ends", () => {
    const stops = trailStops(route, []);
    expect(stops.map((stop) => stop.kind)).toEqual(["start", "end"]);
    expect(stops[0]?.name).toBeNull();
    expect(stops[1]?.along).toBeCloseTo(2000, -1);
  });

  test("keeps places of stop kinds within reach, in walking order", () => {
    const stops = trailStops(route, [
      place("far", 900, 300),
      place("bank", 1200, 20, "banco"),
      place("b", 1500, 30),
      place("a", 500, 50),
    ]);
    expect(stops.map((stop) => stop.placeId)).toEqual([null, "a", "b", null]);
    expect(stops[1]?.along).toBeCloseTo(500, -1);
  });

  test("two stops closer than the spacing keep the one nearer the path", () => {
    const stops = trailStops(route, [
      place("off", 800, 120),
      place("on", 900, 10),
    ]);
    expect(stops.map((stop) => stop.placeId)).toEqual([null, "on", null]);
  });

  test("a place right at an end names that end", () => {
    const stops = trailStops(route, [
      place("shop", 100, 20),
      place("dam", 1900, 20, "parque"),
      place("mid", 1000, 20),
    ]);
    expect(stops.map((stop) => stop.kind)).toEqual(["start", "place", "end"]);
    expect(stops[0]?.name).toBe("Place shop");
    expect(stops[0]?.placeId).toBe("shop");
    expect(stops[0]?.along).toBe(0);
    expect(stops[2]?.name).toBe("Place dam");
    expect(stops[1]?.placeId).toBe("mid");
  });

  test("places within 40 m of an end along the path are not stops", () => {
    const stops = trailStops(route, [place("edge", 20, 10)]);
    expect(stops.map((stop) => stop.placeId)).toEqual([null, null]);
  });
});

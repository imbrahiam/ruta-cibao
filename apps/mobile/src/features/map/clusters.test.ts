import { describe, expect, test } from "bun:test";
import {
  type Clusterable,
  clusterIndex,
  clustersIn,
  countDiscSize,
  drawnSize,
  type MapCluster,
  separated,
  splitZoom,
  stackForm,
  stackMembers,
} from "./clusters";

const WORLD = [-180, -85, 180, 85] as const;

function place(
  id: string,
  hasPicture: boolean,
  lng = -71.35,
  lat = 19.47,
): Clusterable {
  return { id, lng, lat, hasPicture };
}

describe("stackMembers", () => {
  test("puts places with a photo in front, then orders by id", () => {
    const stack = stackMembers([
      place("d", false),
      place("c", true),
      place("a", false),
      place("b", true),
    ]);
    expect(stack.map((item) => item.id)).toEqual(["b", "c", "a"]);
  });

  test("keeps at most the given number", () => {
    expect(stackMembers([place("a", true), place("b", true)], 1)).toHaveLength(
      1,
    );
  });

  test("is stable whatever the input order", () => {
    const members = [place("x", false), place("y", true), place("z", true)];
    const reversed = [...members].reverse();
    expect(stackMembers(members)).toEqual(stackMembers(reversed));
  });
});

describe("clustersIn", () => {
  const near = [
    place("a", true, -71.35, 19.47),
    place("b", false, -71.3501, 19.4701),
    place("c", true, -71.3502, 19.4699),
  ];
  const far = place("far", true, -71.1, 19.6);

  test("merges close places into one stack at low zoom", () => {
    const items = clustersIn(clusterIndex([...near, far]), WORLD, 12, null);
    const stacks = items.filter((item) => item.kind === "cluster");
    expect(stacks).toHaveLength(1);
    const [stack] = stacks;
    if (stack?.kind !== "cluster") throw new Error("expected a stack");
    expect(stack.count).toBe(3);
    expect(stack.stack.map((item) => item.id)).toEqual(["a", "c", "b"]);
    expect(
      items.some((item) => item.kind === "place" && item.place.id === "far"),
    ).toBe(true);
  });

  test("separates every place at street level", () => {
    const items = clustersIn(clusterIndex(near), WORLD, 19, null);
    expect(items.every((item) => item.kind === "place")).toBe(true);
    expect(items).toHaveLength(3);
  });

  test("draws the selected place on its own, out of its stack", () => {
    const items = clustersIn(clusterIndex(near), WORLD, 12, "a");
    const selected = items.filter((item) => item.kind === "place");
    expect(
      selected.map((item) => item.kind === "place" && item.place.id),
    ).toEqual(["a"]);
    const stack = items.find((item) => item.kind === "cluster");
    expect(stack?.kind === "cluster" && stack.count).toBe(2);
  });

  test("a stack left with one member becomes that place", () => {
    const pair = near.slice(0, 2);
    const items = clustersIn(clusterIndex(pair), WORLD, 12, "a");
    expect(
      items.map((item) => item.kind === "place" && item.place.id).sort(),
    ).toEqual(["a", "b"]);
  });
});

describe("separated", () => {
  /** A stack of `count` places at one spot, as clustering hands it over. */
  function stack(
    id: number,
    lng: number,
    lat: number,
    count: number,
  ): MapCluster<Clusterable> {
    const members = Array.from({ length: count }, (_, i) =>
      place(`${id}-${i}`, i === 0, lng, lat),
    );
    return {
      kind: "cluster",
      id,
      lng,
      lat,
      count,
      expansionZoom: 12,
      stack: members.slice(0, 3),
      members,
    };
  }
  /** Degrees of longitude for `points` on screen at `zoom` (256-point tiles). */
  const lngFor = (points: number, zoom: number) =>
    (points / 256 / 2 ** zoom) * 360;
  const ZOOM = 10;

  test("merges two stacks whose drawings would overlap", () => {
    // 42 and 7 a disc's width apart: 44 + 36 drawn, 30 points between centres.
    const items = separated(
      [
        stack(1, -71.35, 19.47, 42),
        stack(2, -71.35 + lngFor(30, ZOOM), 19.47, 7),
      ],
      ZOOM,
      null,
    );
    expect(items).toHaveLength(1);
    const [merged] = items;
    expect(merged?.kind === "cluster" && merged.count).toBe(49);
    expect(merged?.kind === "cluster" && merged.id).toBe(1);
  });

  test("leaves stacks apart once their drawings clear each other", () => {
    const a = stack(1, -71.35, 19.47, 42);
    const b = stack(2, -71.35 + lngFor(80, ZOOM), 19.47, 7);
    const reach = (drawnSize(a, ZOOM) + drawnSize(b, ZOOM)) / 2;
    expect(reach).toBeLessThan(80);
    expect(separated([a, b], ZOOM, null)).toHaveLength(2);
  });

  test("keeps merging until no two frames overlap", () => {
    const step = lngFor(20, ZOOM);
    const items = separated(
      [
        stack(1, -71.35, 19.47, 5),
        stack(2, -71.35 + step, 19.47, 5),
        stack(3, -71.35 + 2 * step, 19.47, 5),
      ],
      ZOOM,
      null,
    );
    expect(items).toHaveLength(1);
    expect(items[0]?.kind === "cluster" && items[0].count).toBe(15);
  });

  test("groups a chain the same whatever the input order", () => {
    // A-B and B-C overlap, A-C do not: the closest pair goes first.
    const a = stack(1, -71.35, 19.47, 5);
    const b = stack(2, -71.35 + lngFor(34, ZOOM), 19.47, 5);
    const c = stack(3, -71.35 + lngFor(66, ZOOM), 19.47, 5);
    const groups = (order: MapCluster<Clusterable>[]) =>
      separated(order, ZOOM, null)
        .map((item) =>
          item.kind === "cluster"
            ? item.members.map((m) => m.id).sort()
            : [item.place.id],
        )
        .sort();
    const expected = groups([a, b, c]);
    for (const order of [
      [a, c, b],
      [b, a, c],
      [b, c, a],
      [c, a, b],
      [c, b, a],
    ])
      expect(groups(order)).toEqual(expected);
  });

  test("does not change between 13.0 and 13.9", () => {
    const a = stack(1, -71.35, 19.47, 5);
    const b = stack(2, -71.35 + lngFor(70, 13), 19.47, 5);
    const shape = (zoom: number) =>
      separated([a, b], zoom, null).map((item) =>
        item.kind === "cluster" ? item.count : 1,
      );
    expect(shape(13.9)).toEqual(shape(13));
    expect(shape(13.9)).toHaveLength(2);
  });

  test("never takes in the selected place", () => {
    const chosen: MapCluster<Clusterable> = {
      kind: "place",
      place: place("chosen", true, -71.35 + lngFor(10, ZOOM), 19.47),
    };
    const items = separated(
      [stack(1, -71.35, 19.47, 5), chosen],
      ZOOM,
      "chosen",
    );
    expect(items).toHaveLength(2);
  });

  test("leaves two single places to the spacing pass", () => {
    const items = separated(
      [
        { kind: "place", place: place("a", true, -71.35, 19.47) },
        {
          kind: "place",
          place: place("b", true, -71.35 + lngFor(10, ZOOM), 19.47),
        },
      ],
      ZOOM,
      null,
    );
    expect(items).toHaveLength(2);
  });
});

describe("splitZoom", () => {
  // Five places a few metres apart in Sabaneta's park, one across town.
  const park = [
    place("a", true, -71.3416, 19.4747),
    place("b", false, -71.3417, 19.4748),
    place("c", true, -71.3415, 19.4746),
    place("d", false, -71.3418, 19.4745),
    place("e", true, -71.3414, 19.4749),
  ];
  const across = place("far", true, -71.31, 19.49);
  const index = clusterIndex([...park, across]);
  const person = { lng: -71.3416, lat: 19.4747 };

  test("comes in until no stack covers the dot", () => {
    const zoom = splitZoom(index, person, 13);
    expect(zoom).toBeGreaterThan(13);
    expect(zoom).toBeLessThanOrEqual(17);
    const stacks = clustersIn(
      index,
      [
        person.lng - 0.001,
        person.lat - 0.001,
        person.lng + 0.001,
        person.lat + 0.001,
      ],
      zoom,
      null,
    ).filter((item) => item.kind === "cluster");
    expect(stacks).toHaveLength(0);
  });

  test("never goes past 17", () => {
    const crowd = Array.from({ length: 6 }, (_, i) =>
      place(`same-${i}`, false, -71.3416, 19.4747),
    );
    expect(splitZoom(clusterIndex(crowd), person, 13)).toBe(17);
  });

  test("stays put when nothing covers the dot", () => {
    expect(splitZoom(index, { lng: -71.25, lat: 19.6 }, 15)).toBe(15);
  });

  test("never zooms out a closer view", () => {
    expect(splitZoom(index, person, 18)).toBe(18);
  });
});

describe("stackForm", () => {
  test("fans photos from zoom 13, one card from 11, the count below", () => {
    expect(stackForm(14)).toBe("fan");
    expect(stackForm(13)).toBe("fan");
    expect(stackForm(12.9)).toBe("card");
    expect(stackForm(11)).toBe("card");
    expect(stackForm(10.9)).toBe("count");
    expect(stackForm(7)).toBe("count");
  });

  test("an unknown zoom keeps the fan", () => {
    expect(stackForm(Number.NaN)).toBe("fan");
  });
});

describe("countDiscSize", () => {
  test("grows in three steps with the count", () => {
    expect(countDiscSize(2)).toBe(36);
    expect(countDiscSize(9)).toBe(36);
    expect(countDiscSize(10)).toBe(44);
    expect(countDiscSize(49)).toBe(44);
    expect(countDiscSize(50)).toBe(52);
    expect(countDiscSize(181)).toBe(52);
  });
});

import { describe, expect, test } from "bun:test";
import {
  type Clusterable,
  clusterIndex,
  clustersIn,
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

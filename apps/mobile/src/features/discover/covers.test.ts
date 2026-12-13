import { describe, expect, test } from "bun:test";
import { kindCovers, mergeCovers } from "./covers";

describe("kindCovers", () => {
  test("takes the first photo of each kind and skips places without one", () => {
    expect(
      kindCovers([
        { categoryId: "parque", imageUrl: null },
        { categoryId: "parque", imageUrl: "a.jpg" },
        { categoryId: "parque", imageUrl: "b.jpg" },
        { categoryId: "bar", imageUrl: "c.jpg" },
        { categoryId: "banco", imageUrl: null },
      ]),
    ).toEqual({ parque: "a.jpg", bar: "c.jpg" });
  });
});

describe("mergeCovers", () => {
  test("joins the shelves, the first shelf winning a shared kind", () => {
    const covers = mergeCovers([
      { covers: { parque: "a.jpg" } },
      { covers: { parque: "z.jpg", bar: "c.jpg" } },
    ]);
    expect([...covers]).toEqual([
      ["parque", "a.jpg"],
      ["bar", "c.jpg"],
    ]);
  });

  test("reads a shelf kept without pictures as having none", () => {
    expect(mergeCovers([{}]).size).toBe(0);
  });
});

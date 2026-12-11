import { expect, test } from "bun:test";
import {
  afterDecision,
  preview,
  type ReviewItem,
  reviewActions,
  reviewStatus,
} from "./review";

const card = {
  id: "item",
  createdAt: "2026-12-09T12:00:00.000Z",
  municipalityName: "Monción",
  title: "Item",
};

test("moderating a traffic report's text keeps the road report on the desk", () => {
  const report: ReviewItem = {
    ...card,
    queue: "traffic",
    publication: "pending",
    snippet: "There's a fallen tree.",
  };
  expect(reviewActions(report).map((action) => action.label)).toEqual([
    "hideText",
    "publishText",
    "removeTraffic",
  ]);
  const hidden = afterDecision(report, "reject");
  if (!hidden) throw new Error("The road report should remain live");
  expect(reviewStatus(hidden)).toBe("textHidden");
  expect(reviewActions(hidden).map((action) => action.label)).toEqual([
    "removeTraffic",
  ]);
  expect(afterDecision(hidden, "remove")).toBeNull();
});

test("publishing an unanswered consultation swaps publish for the official reply link", () => {
  const consultation: ReviewItem = {
    ...card,
    queue: "consultations",
    publication: "pending",
    slug: "consulta",
    awaitingAnswer: true,
  };
  const published = afterDecision(consultation, "approve");
  if (!published)
    throw new Error("The consultation should still need an answer");
  expect(reviewStatus(published)).toBe("casePublished");
  expect(reviewActions(published)).toEqual([
    { label: "hideCase", verdict: "reject", primary: false, needsNote: true },
    { label: "respond", slug: "consulta", primary: true },
  ]);
  expect(
    afterDecision({ ...consultation, awaitingAnswer: false }, "approve"),
  ).toBeNull();
});

test("both content report verdicts require a note, while photo verdicts do not", () => {
  expect(reviewActions({ ...card, queue: "contentReports" })).toMatchObject([
    { label: "dismiss", needsNote: true },
    { label: "remove", needsNote: true },
  ]);
  expect(reviewActions({ ...card, queue: "photos" })).toMatchObject([
    { label: "reject", needsNote: false },
    { label: "publish", needsNote: false },
  ]);
});

test("a preview cuts a long text on a word and keeps a short one whole", () => {
  expect(preview("  Un   texto corto ")).toBe("Un texto corto");
  expect(preview(null)).toBe("");
  const long = preview("palabra ".repeat(20), 60);
  expect(long.length).toBeLessThanOrEqual(61);
  expect(long.endsWith("…")).toBe(true);
  expect(long.endsWith(" …")).toBe(false);
});

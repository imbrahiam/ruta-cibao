import { expect, test } from "bun:test";
import {
  afterDecision,
  doneKeys,
  preview,
  type ReviewItem,
  requestLine,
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

test("every action a card can offer has a toast key", () => {
  const items: ReviewItem[] = [
    ...(
      ["places", "reports", "photos", "claims", "contentReports"] as const
    ).map((queue): ReviewItem => ({ ...card, queue })),
    {
      ...card,
      queue: "traffic",
      publication: "pending",
      snippet: "Texto",
    },
    {
      ...card,
      queue: "consultations",
      publication: "pending",
      slug: "caso",
      awaitingAnswer: true,
    },
    {
      ...card,
      queue: "consultations",
      publication: "published",
      slug: "caso",
      awaitingAnswer: false,
    },
  ];
  for (const item of items) {
    for (const action of reviewActions(item)) {
      if (action.label === "respond") continue;
      expect(doneKeys[action.label]).toBe(`done.${action.label}`);
    }
  }
});

test("a request with nothing written names who sent it, never empty quotes", () => {
  const photo: ReviewItem = {
    ...card,
    queue: "photos",
    requester: "Miguelina",
  };
  expect(requestLine(photo)).toBe("Miguelina");
  expect(requestLine({ ...photo, snippet: "   " })).toBe("Miguelina");
  expect(requestLine({ ...photo, snippet: "Colmado de barrio" })).toEqual({
    name: "Miguelina",
    text: "Colmado de barrio",
  });
  expect(requestLine(card)).toBe("Monción");
});

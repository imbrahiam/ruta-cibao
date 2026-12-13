import { afterEach, expect, mock, test } from "bun:test";
import * as React from "react";

const SCHEME = "rutacibao-test";
const HOST = "rutacibao.app";

// The build config reads Expo constants, which need the native runtime.
mock.module("./config", () => ({ APP_SCHEME: SCHEME, LINK_HOSTS: [HOST] }));
// Read the pending store directly instead of through a rendered hook.
mock.module("react", () => ({
  ...React,
  useSyncExternalStore: (_subscribe: unknown, snapshot: () => unknown) =>
    snapshot(),
}));

const { consumeLink, redirectSystemLink, usePendingLink } = await import(
  "./deep-links"
);

afterEach(() => {
  const pending = usePendingLink();
  if (pending) consumeLink(pending.id);
});

test("a scheme share link is accepted and lands on the root", () => {
  expect(redirectSystemLink(`${SCHEME}://s/place/x`)).toBe("/");
  expect(usePendingLink()?.target).toEqual({ kind: "place", ref: "x" });
});

test("an https share link on one of the build's hosts is accepted", () => {
  expect(redirectSystemLink(`https://${HOST}/s/consultation/agua-mao`)).toBe(
    "/",
  );
  expect(usePendingLink()?.target).toEqual({
    kind: "consultation",
    ref: "agua-mao",
  });
});

test("an https share link keeps its target when tracking is added", () => {
  expect(
    redirectSystemLink(
      `https://${HOST}/s/place/cafe-mao?fbclid=abc&utm_source=whatsapp#top`,
    ),
  ).toBe("/");
  expect(usePendingLink()?.target).toEqual({ kind: "place", ref: "cafe-mao" });
});

test("an https link with credentials is not accepted", () => {
  expect(redirectSystemLink(`https://user:pw@${HOST}/s/place/x`)).toBe("/");
  expect(usePendingLink()).toBeNull();
});

test("the legacy inbox link opens Notificaciones", () => {
  expect(redirectSystemLink("/contributions?section=inbox")).toBe(
    "/notifications",
  );
  expect(redirectSystemLink(`${SCHEME}://contributions?section=inbox`)).toBe(
    "/notifications",
  );
  expect(usePendingLink()).toBeNull();
});

test("an internal screen's path lands on the root with nothing pending", () => {
  expect(redirectSystemLink(`${SCHEME}://staff/step-up`)).toBe("/");
  expect(usePendingLink()).toBeNull();
});

test("a share link on a foreign host lands on the root, not accepted", () => {
  expect(redirectSystemLink("https://example.com/s/place/x")).toBe("/");
  expect(usePendingLink()).toBeNull();
});

test("the root stays the root", () => {
  expect(redirectSystemLink("/")).toBe("/");
  expect(usePendingLink()).toBeNull();
});

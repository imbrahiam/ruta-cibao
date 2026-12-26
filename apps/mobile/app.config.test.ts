import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { usesLocalhost, writeReleaseCleartextRule } from "./app.config";

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "ruta-cleartext-"));
});
afterEach(() => rm(root, { recursive: true, force: true }));

async function releaseFiles(): Promise<string[]> {
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  return entries.filter((entry) => entry.isFile()).map((entry) => entry.name);
}

test("a release build against a local API allows plain HTTP to localhost only", async () => {
  await writeReleaseCleartextRule(root, "http://localhost:3300");

  const release = join(root, "app/src/release");
  const rule = await readFile(
    join(release, "res/xml/network_security_config.xml"),
    "utf8",
  );
  const domains = [...rule.matchAll(/<domain [^>]*>([^<]+)</g)];
  expect(domains.map((match) => match[1])).toEqual(["localhost"]);
  expect(rule).not.toContain("base-config");
  expect(
    await readFile(join(release, "AndroidManifest.xml"), "utf8"),
  ).toContain('android:networkSecurityConfig="@xml/network_security_config"');
});

test("a public build drops the exception a local build left behind", async () => {
  await writeReleaseCleartextRule(root, "http://localhost:3300");
  await writeReleaseCleartextRule(root, "https://demo.rutacibao.app");
  expect(await releaseFiles()).toEqual([]);
});

test.each([
  "https://demo.rutacibao.app",
  "https://localhost:3300",
  "http://localhost.example.com",
  "http://192.168.1.20:3300",
  "http://localhost@example.com",
  "localhost:3300",
  undefined,
])("%p gets no plain HTTP", async (origin) => {
  expect(usesLocalhost(origin)).toBe(false);
  await writeReleaseCleartextRule(root, origin);
  expect(await releaseFiles()).toEqual([]);
});

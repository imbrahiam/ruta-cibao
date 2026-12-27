import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  compactWays,
  decodeRoadsSnapshot,
  roadRows,
} from "../../../scripts/db/roads-snapshot";
import {
  assertLocal,
  demoEnv,
  loadDemoEnv,
  newDemoEnvFile,
} from "../../../scripts/ops/demo-env";
import { describeReports, unfinished } from "../../../scripts/ops/demo-reports";

test("the local demo rejects remote services and PostgreSQL host overrides", async () => {
  const example = await Bun.file(
    new URL("../../../.env.example", import.meta.url),
  ).text();
  const env = demoEnv(example, newDemoEnvFile(example));
  expect(env.LOCAL_DEMO_PHONES?.split(",")).toHaveLength(30);
  expect(env.LOCAL_DEMO_OTP).toMatch(/^\d{6}$/);
  for (const DATABASE_URL of [
    "postgres://localhost@remote.example/db",
    "postgres://localhost/db?host=remote.example",
    "postgres://localhost/db?hostaddr=192.0.2.1",
  ]) {
    expect(() => assertLocal({ ...env, DATABASE_URL })).toThrow("DATABASE_URL");
  }
  expect(() =>
    assertLocal({ ...env, S3_ENDPOINT: "http://localhost.example" }),
  ).toThrow("S3_ENDPOINT");
});

test("the pinned roads load offline with longitude first and unique OSM ids", async () => {
  const snapshot = decodeRoadsSnapshot(
    await Bun.file(
      new URL(
        "../../../scripts/db/sources/content/santiago-rodriguez-osm-roads.json.gz",
        import.meta.url,
      ),
    ).bytes(),
  );
  const rows = roadRows(snapshot);
  expect(rows.length).toBeGreaterThanOrEqual(4529);
  expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length);
  expect(
    rows.every((row) =>
      row.path.every(({ x, y }) => x < -70 && x > -73 && y > 18 && y < 21),
    ),
  ).toBe(true);
  const broken = { ...snapshot, ways: [[1, null, "track", [1, 2, 3, 4, 5]]] };
  expect(() =>
    decodeRoadsSnapshot(Bun.gzipSync(JSON.stringify(broken))),
  ).toThrow();
  expect(
    compactWays([
      { id: 1 },
      {
        id: 2,
        geometry: [
          { lon: -71.1234567, lat: 19 },
          { lon: -71, lat: 20 },
        ],
      },
    ]),
  ).toEqual([[2, null, "unclassified", [-71.123457, 19, -71, 20]]]);
});

test("a failed or pending weekly report is not finished, and is named", () => {
  const base = {
    municipalityId: "sabaneta",
    periodStart: new Date("2026-12-14T04:00:00Z"),
    failureReason: null,
    pdfStorageKey: null,
  };
  const left = unfinished([
    { ...base, id: "done", status: "ready", pdfStorageKey: "reports/a.pdf" },
    { ...base, id: "unrendered", status: "ready" },
    { ...base, id: "unbuilt", status: "pending" },
    {
      ...base,
      id: "broken",
      status: "failed",
      failureReason: "metrics_failed",
    },
  ]);
  expect(left.map((report) => report.id)).toEqual([
    "unrendered",
    "unbuilt",
    "broken",
  ]);
  expect(describeReports(left)).toContain(
    "sabaneta, week of 2026-12-14 (broken): failed, metrics_failed",
  );
});

test("the first demo run uses the same generated settings as later runs", async () => {
  const example = await Bun.file(
    new URL("../../../.env.example", import.meta.url),
  ).text();
  const filename = join(
    await mkdtemp(join(tmpdir(), "ruta-demo-")),
    "settings",
  );
  try {
    const first = await loadDemoEnv(example, filename);
    expect(first.APP_ENCRYPTION_KEY).toMatch(/^[a-f0-9]{64}$/);
    expect(first.APNS_ENVIRONMENT).toBe("sandbox");
    expect(first).toEqual(await loadDemoEnv(example, filename));
  } finally {
    await rm(dirname(filename), { recursive: true });
  }
});

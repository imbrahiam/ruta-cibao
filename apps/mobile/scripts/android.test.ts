import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkAvd, systemImage } from "./android";

test("only ruta_pixel can receive the development app", () => {
  expect(() => checkAvd("ruta_pixel\r\nOK")).not.toThrow();
  // What adb prints on Windows.
  expect(() => checkAvd("ruta_pixel\r\r\nOK\r\r\n")).not.toThrow();
  expect(() => checkAvd("another_pixel\nOK")).toThrow("expected ruta_pixel");
});

test("an installed Play image works on Apple silicon without another download", async () => {
  const sdk = await mkdtemp(join(tmpdir(), "ruta-sdk-"));
  try {
    const image = "system-images;android-36;google_apis_playstore;arm64-v8a";
    await Bun.write(join(sdk, ...image.split(";"), "system.img"), "test");
    expect(await systemImage(sdk, "arm64-v8a")).toBe(image);
    await expect(systemImage(sdk, "x86_64")).rejects.toThrow("x86_64");
  } finally {
    await rm(sdk, { recursive: true });
  }
});

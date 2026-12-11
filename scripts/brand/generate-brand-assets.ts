/**
 * Install the web favicon and Apple touch icon. The artwork itself is built by
 * `scripts/brand/export-logo.ts` into `brand/logo/`.
 * Run: bun scripts/brand/export-logo.ts && bun scripts/brand/generate-brand-assets.ts
 */
import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";

const ROOT = path.join(import.meta.dirname, "../..");
const LOGO = path.join(ROOT, "brand/logo");
const WEB_APP = path.join(ROOT, "apps/web/src/app");

async function install(from: string, to: string) {
  await mkdir(path.dirname(to), { recursive: true });
  await copyFile(path.join(LOGO, from), to);
  console.log(`wrote ${path.relative(ROOT, to)}`);
}

await install("web/icon.svg", path.join(WEB_APP, "icon.svg"));
await install("web/apple-icon.png", path.join(WEB_APP, "apple-icon.png"));

/**
 * Regenerate the app's launcher and splash images from the shared Vínculo geometry.
 * The web keeps its own hand-tuned icons in `apps/web/src/app`.
 * Run: bun run apps/mobile/scripts/generate-brand-assets.ts
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { BRAND_COLORS, MARK } from "@ruta/shared/brand";
import sharp from "sharp";

const MOBILE_OUT = path.join(import.meta.dirname, "../assets/images");
const SIZE = MARK.viewBox;

function mark(color: string, scale = 1) {
  const offset = (SIZE * (1 - scale)) / 2;
  const links = MARK.links.map((d) => `<path d="${d}"/>`).join("");
  return `<g transform="translate(${offset} ${offset}) scale(${scale})"><g transform="${MARK.transform}" fill="none" stroke="${color}" stroke-width="${MARK.strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${links}</g></g>`;
}

function canvas(body: string, background = "") {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}"><title>Ruta Cibao</title>${background}${body}</svg>`;
}

async function render(svg: string, destination: string, size: number) {
  await sharp(Buffer.from(svg)).resize(size, size).png().toFile(destination);
  console.log(`wrote ${path.relative(process.cwd(), destination)}`);
}

const tile = `<rect width="${SIZE}" height="${SIZE}" fill="${BRAND_COLORS.pine}"/>`;
const appIcon = canvas(mark(BRAND_COLORS.white), tile);

await mkdir(MOBILE_OUT, { recursive: true });
await render(appIcon, path.join(MOBILE_OUT, "icon.png"), 1024);
await render(
  canvas(mark(BRAND_COLORS.pine)),
  path.join(MOBILE_OUT, "splash-icon.png"),
  512,
);
// Keep the complete silhouette inside Android's central 66dp safe circle on a 108dp layer.
const adaptiveForeground = canvas(mark(BRAND_COLORS.white, 0.64));
await render(
  adaptiveForeground,
  path.join(MOBILE_OUT, "android-icon-foreground.png"),
  1024,
);
await render(
  adaptiveForeground,
  path.join(MOBILE_OUT, "android-icon-monochrome.png"),
  1024,
);

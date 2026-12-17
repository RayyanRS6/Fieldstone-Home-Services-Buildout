#!/usr/bin/env node
/**
 * Renders the PWA / touch icons from the brand mark into public/icons.
 * Run once (or after changing the mark):  node scripts/make-icons.mjs
 */
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright-core";

const ORANGE = "#ea580c";

/** `pad` = share of the canvas left empty around the glyph (maskable icons need a larger safe zone). */
function svg({ size, radius, pad }) {
  const inner = size * (1 - pad * 2);
  const scale = inner / 32;
  const offset = size * pad;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <rect width="${size}" height="${size}" rx="${radius}" fill="${ORANGE}"/>
    <g transform="translate(${offset} ${offset}) scale(${scale})" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <path d="M8.5 16.25 16 9.5l7.5 6.75"/>
      <path d="M11.75 22h8.5"/>
    </g>
  </svg>`;
}

const ICONS = [
  { file: "icon-192.png", size: 192, radius: 44, pad: 0 },
  { file: "icon-512.png", size: 512, radius: 116, pad: 0 },
  // Maskable: full-bleed square, glyph inside the 80% safe zone.
  { file: "icon-maskable-512.png", size: 512, radius: 0, pad: 0.14 },
  // iOS applies its own mask: full-bleed square.
  { file: "apple-touch-icon.png", size: 180, radius: 0, pad: 0.06 },
];

const outDir = resolve("public/icons");
await mkdir(outDir, { recursive: true });

const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  for (const icon of ICONS) {
    const page = await browser.newPage({ viewport: { width: icon.size, height: icon.size } });
    await page.setContent(
      `<html><body style="margin:0;background:transparent">${svg(icon)}</body></html>`,
    );
    await page.screenshot({ path: resolve(outDir, icon.file), omitBackground: true });
    await page.close();
    console.log(`wrote public/icons/${icon.file}`);
  }
} finally {
  await browser.close();
}

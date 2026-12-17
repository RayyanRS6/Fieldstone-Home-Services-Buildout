#!/usr/bin/env node
/**
 * Headless screenshot helper (uses the Microsoft Edge already on this machine
 * through playwright-core — no browser download).
 *
 *   node scripts/shot.mjs <path-or-url> <out.png> [options]
 *
 * Examples
 *   node scripts/shot.mjs /app .shots/dashboard/desktop.png
 *   node scripts/shot.mjs /app/pipeline .shots/pipeline/mobile-dark.png --mobile --dark
 *   node scripts/shot.mjs /app/jobs .shots/jobs/sheet.png --click="[data-testid=job-row]" --wait=900
 *
 * Options
 *   --mobile | --tablet | --laptop | --size=WxH   viewport (default desktop 1440x900)
 *   --dark                    dark theme
 *   --full                    full-page screenshot (tall pages get big — prefer --scroll)
 *   --scroll=PX               scroll the main scroller down by PX before the shot
 *   --wait=MS                 settle time after load / after each action (default 1200).
 *                             Pages with charts need --wait=2500: charts mount after the page and animate in.
 *   --company=ID              open as this company workspace (sets the persisted session)
 *   --at=HH:MM | --at=ISO     freeze the page clock (today at HH:MM local, or an exact moment) — the demo data
 *                             follows the clock, so review mid-day states at night with e.g. --at=10:30
 *   --ls=key=value            extra localStorage entries (repeatable)
 *   --click=SELECTOR          click an element before the shot (repeatable, in order)
 *   --hover=SELECTOR          hover an element before the shot
 *   --type=SELECTOR::TEXT     type into an element (repeatable)
 *   --press=KEY               press a key, e.g. Escape, Control+k (repeatable)
 *   --drag=FROM::TO           drag one element onto another (pointer events, in steps)
 *   --selector=SELECTOR       clip the screenshot to one element
 *   --eval=JS                 run JS in the page before the shot
 *
 * Console errors and uncaught exceptions are printed — treat any as a bug.
 * Dev server must be running on http://localhost:5183 (override with SHOT_BASE).
 */
import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { chromium } from "playwright-core";

const args = process.argv.slice(2);
const positional = args.filter((a) => !a.startsWith("--"));
const flags = args.filter((a) => a.startsWith("--"));

if (positional.length < 2) {
  console.error("Usage: node scripts/shot.mjs <path-or-url> <out.png> [options]  (see file header)");
  process.exit(2);
}

const [target, outArg] = positional;
const base = process.env.SHOT_BASE ?? "http://localhost:5183";
const url = /^https?:\/\//.test(target) ? target : `${base}${target.startsWith("/") ? "" : "/"}${target}`;
const out = resolve(outArg);

const has = (name) => flags.includes(`--${name}`);
const value = (name) => flags.find((f) => f.startsWith(`--${name}=`))?.slice(name.length + 3);
const values = (name) => flags.filter((f) => f.startsWith(`--${name}=`)).map((f) => f.slice(name.length + 3));

const PRESETS = {
  desktop: { width: 1440, height: 900, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  laptop: { width: 1280, height: 800, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  tablet: { width: 820, height: 1180, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
  mobile: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

let device = PRESETS.desktop;
if (has("mobile")) device = PRESETS.mobile;
else if (has("tablet")) device = PRESETS.tablet;
else if (has("laptop")) device = PRESETS.laptop;
const size = value("size");
if (size) {
  const [w, h] = size.split("x").map(Number);
  device = { ...PRESETS.desktop, width: w, height: h };
}

const wait = Number(value("wait") ?? 1200);
const dark = has("dark");
const company = value("company");

const storage = {};
storage["fieldstone.theme"] = dark ? "dark" : "light";
if (company) {
  storage["fieldstone.session"] = JSON.stringify({
    state: { companyId: company, fieldMemberByCompany: {} },
    version: 1,
  });
}
for (const entry of values("ls")) {
  const i = entry.indexOf("=");
  if (i > 0) storage[entry.slice(0, i)] = entry.slice(i + 1);
}

const browser = await chromium.launch({ channel: "msedge", headless: true });
const problems = [];
try {
  const context = await browser.newContext({
    viewport: { width: device.width, height: device.height },
    deviceScaleFactor: device.deviceScaleFactor,
    isMobile: device.isMobile,
    hasTouch: device.hasTouch,
    colorScheme: dark ? "dark" : "light",
    reducedMotion: "no-preference",
  });
  await context.addInitScript((entries) => {
    try {
      for (const [k, v] of Object.entries(entries)) {
        if (localStorage.getItem(k) === null || k === "fieldstone.theme") localStorage.setItem(k, v);
      }
    } catch {
      /* ignore */
    }
  }, storage);

  const at = value("at");
  if (at) {
    const clock = /^\d{1,2}:\d{2}$/.test(at)
      ? (() => {
          const [h, m] = at.split(":").map(Number);
          const day = new Date();
          day.setHours(h, m, 0, 0);
          return day;
        })()
      : new Date(at);
    if (Number.isNaN(clock.getTime())) throw new Error(`--at: cannot read "${at}"`);
    // Date.now() / new Date() return this moment; timers keep running, so the app still animates and settles.
    await context.clock.setFixedTime(clock);
  }

  const page = await context.newPage();
  page.on("console", (msg) => {
    if (msg.type() === "error") problems.push(`console.error: ${msg.text()}`);
  });
  page.on("pageerror", (err) => problems.push(`uncaught: ${err.message}`));
  page.on("requestfailed", (req) => {
    const failure = req.failure()?.errorText ?? "";
    if (!failure.includes("ERR_ABORTED")) problems.push(`request failed: ${req.url()} ${failure}`);
  });

  await page.goto(url, { waitUntil: "networkidle", timeout: 45_000 });
  await page.waitForTimeout(wait);

  const settle = () => page.waitForTimeout(Math.min(wait, 700));

  for (const flag of flags) {
    const eq = flag.indexOf("=");
    if (eq === -1) continue;
    const name = flag.slice(2, eq);
    const val = flag.slice(eq + 1);
    if (name === "click") {
      await page.locator(val).first().click({ timeout: 8000 });
      await settle();
    } else if (name === "hover") {
      await page.locator(val).first().hover({ timeout: 8000 });
      await settle();
    } else if (name === "type") {
      const [sel, ...rest] = val.split("::");
      await page.locator(sel).first().fill(rest.join("::"), { timeout: 8000 });
      await settle();
    } else if (name === "press") {
      await page.keyboard.press(val);
      await settle();
    } else if (name === "drag") {
      const [from, to] = val.split("::");
      const a = await page.locator(from).first().boundingBox();
      const b = await page.locator(to).first().boundingBox();
      if (a && b) {
        await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
        await page.mouse.down();
        await page.mouse.move(a.x + a.width / 2 + 12, a.y + a.height / 2 + 12, { steps: 4 });
        await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 18 });
        await page.waitForTimeout(250);
        await page.mouse.up();
        await settle();
      } else {
        problems.push(`drag: could not find ${a ? to : from}`);
      }
    } else if (name === "eval") {
      await page.evaluate(val);
      await settle();
    } else if (name === "scroll") {
      const px = Number(val);
      await page.evaluate((y) => {
        const candidates = [...document.querySelectorAll("main, [data-scroll-root], [data-slot=sidebar-inset]")];
        const scroller =
          candidates.find((el) => el.scrollHeight > el.clientHeight + 4 && getComputedStyle(el).overflowY !== "visible") ??
          document.scrollingElement;
        scroller?.scrollBy({ top: y, behavior: "instant" });
        window.scrollBy({ top: scroller === document.scrollingElement ? 0 : 0 });
      }, px);
      await settle();
    }
  }

  await mkdir(dirname(out), { recursive: true });
  const selector = value("selector");
  if (selector) {
    await page.locator(selector).first().screenshot({ path: out });
  } else {
    await page.screenshot({ path: out, fullPage: has("full") });
  }

  console.log(`saved ${out}  (${device.width}x${device.height}${dark ? ", dark" : ""}) ← ${url}`);
  if (problems.length) {
    console.log(`\n${problems.length} PROBLEM(S) — fix these:`);
    for (const p of [...new Set(problems)].slice(0, 25)) console.log(`  • ${p}`);
  } else {
    console.log("no console errors");
  }
} finally {
  await browser.close();
}

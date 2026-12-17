#!/usr/bin/env node
/**
 * End-to-end demo stories: the product walked the way a client demo walks it.
 *
 *   node scripts/e2e.mjs                 every story, one after another
 *   node scripts/e2e.mjs b               one story, by letter or name ("b" or "customer-to-field")
 *   node scripts/e2e.mjs a d g           several
 *   node scripts/e2e.mjs --list          the stories and what each one walks
 *
 * Options
 *   --at=HH:MM   freeze the page clock at today HH:MM for every story. Without it each story runs at its own
 *                working-day moment: 10:30, and 09:40 for c (the technician's morning, before the first site
 *                visit). The demo data follows the clock: at night everyone is off duty and no stop has started.
 *   --jobs=N     run N stories side by side, each in its own browser context (default 1)
 *
 * Each story runs in ONE page and moves between screens by clicking in-app links, as a person would: the store
 * is in memory, so a reload would reset the data the story is building (the dev server's hot-update socket is
 * stubbed in these pages, so an edit elsewhere cannot reload one mid-story). Every step is checked and
 * screenshotted to .shots/e2e/<story>/<NN>-<step>.png. A console error, an uncaught exception or a failed request
 * fails the step it happened in, and a story stops at its first failing step (story i's three verdicts each run
 * regardless, and leave the text they judged in .shots/e2e/i-three-scenarios/texts.json). The run ends with a
 * pass / fail table (also written to .shots/e2e/report.json); the exit code is 1 when anything failed.
 *
 * Needs the dev server on http://localhost:5183 (or SHOT_BASE) and Microsoft Edge: playwright-core drives the
 * browser already on the machine, nothing is downloaded.
 */
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { chromium } from "playwright-core";

const ROOT = resolve(import.meta.dirname, "..");
const OUT = join(ROOT, ".shots", "e2e");
const BASE = (process.env.SHOT_BASE ?? "http://localhost:5183").replace(/\/$/, "");

/** How long a step waits for what it expects before it fails. */
const TIMEOUT = 15_000;
/** A beat after each step, so its screenshot shows the result rather than the transition into it. */
const SETTLE = 350;

const DEVICES = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

/* ── the run ───────────────────────────────────────────────────────────── */

/** Thrown by a failed step: the story stops there (later steps build on it). */
class StoryStopped extends Error {}

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const slug = (text) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
/** The first line of an error; for a Playwright action, plus the locator it was waiting for. */
function firstLine(error) {
  // oxlint-disable-next-line no-control-regex -- strips the ANSI colour codes in Playwright's messages
  const text = String(error instanceof Error ? error.message : error).replace(/\u001b\[[\d;]*m/g, "");
  const [head] = text.split("\n");
  const waiting = /waiting for (.+)/.exec(text)?.[1];
  return (waiting && !head.includes(waiting) ? `${head} — waiting for ${waiting}` : head).slice(0, 400);
}
const squash = (text) => text.replace(/\s+/g, " ").trim();
const seconds = (ms) => `${(ms / 1000).toFixed(1)}s`;

/**
 * Runs in every page before the app: light theme, the story's company, and a recorder of every toast title
 * shown, with the path it was shown on (story b checks the homeowner never sees one).
 */
function preparePage({ company }) {
  try {
    localStorage.setItem("fieldstone.theme", "light");
    if (company) {
      localStorage.setItem(
        "fieldstone.session",
        JSON.stringify({ state: { companyId: company, fieldMemberByCompany: {} }, version: 1 }),
      );
    }
  } catch {
    /* storage can be unavailable on error pages */
  }
  const seen = new Set();
  window.__e2eToasts = [];
  setInterval(() => {
    for (const el of document.querySelectorAll("[data-slot=toast-title]")) {
      const text = el.textContent?.trim();
      const key = `${location.pathname} :: ${text}`;
      if (text && !seen.has(key)) {
        seen.add(key);
        window.__e2eToasts.push({ path: location.pathname, text });
      }
    }
  }, 80);
}

/** One story's page, its steps and the helpers the stories share. */
class Story {
  constructor(definition, page, dir) {
    this.definition = definition;
    this.page = page;
    this.dir = dir;
    this.steps = [];
    this.current = undefined;
    /** Console problems seen before the first step. */
    this.early = [];
    page.on("console", (message) => {
      if (message.type() === "error") this.problem(`console.error: ${message.text()}`);
    });
    page.on("pageerror", (error) => this.problem(`uncaught: ${error.message}`));
    page.on("requestfailed", (request) => {
      const reason = request.failure()?.errorText ?? "";
      if (!reason.includes("ERR_ABORTED")) this.problem(`request failed: ${request.url()} ${reason}`);
    });
  }

  get phone() {
    return this.definition.device === "phone";
  }

  problem(text) {
    (this.current?.problems ?? this.early).push(text.slice(0, 300));
  }

  /** Extra lines for the report under the current step, e.g. every hit of a text check. */
  set details(lines) {
    if (this.current) this.current.details = lines;
  }

  /**
   * A named step: runs, settles, screenshots. Throws StoryStopped when it failed, unless `soft` (a verdict
   * whose failure the rest of the story does not depend on).
   */
  async step(name, run, { soft = false } = {}) {
    const record = { n: this.steps.length + 1, name, ok: true, ms: 0, error: "", problems: [...this.early], shot: "" };
    this.early = [];
    this.steps.push(record);
    this.current = record;
    const started = Date.now();
    try {
      await run();
    } catch (error) {
      record.ok = false;
      record.error = firstLine(error);
    }
    await this.page.waitForTimeout(SETTLE).catch(() => undefined);
    const file = join(this.dir, `${String(record.n).padStart(2, "0")}-${slug(name)}.png`);
    try {
      await this.page.screenshot({ path: file });
      record.shot = relative(ROOT, file).replace(/\\/g, "/");
    } catch {
      /* the page may be gone */
    }
    record.ms = Date.now() - started;
    if (record.ok && record.problems.length > 0) {
      record.ok = false;
      record.error = record.problems[0];
    }
    const id = `${this.definition.key}${String(record.n).padStart(2, "0")}`;
    console.log(`  ${record.ok ? "✓" : "✗"} ${id} ${name}  ${seconds(record.ms)}${record.ok ? "" : `\n      ${record.error}`}`);
    if (!record.ok && !soft) throw new StoryStopped(record.error);
  }

  /* assertions */

  check(condition, message) {
    if (!condition) throw new Error(message);
  }

  /** Polls `probe` until it returns something truthy (and returns it); fails with `message` and the last value. */
  async until(probe, message, timeout = TIMEOUT) {
    const deadline = Date.now() + timeout;
    let last;
    for (;;) {
      try {
        last = await probe();
        if (last) return last;
      } catch (error) {
        last = firstLine(error);
      }
      if (Date.now() > deadline) {
        const detail = typeof last === "string" && last ? ` (last: ${last.slice(0, 160)})` : "";
        throw new Error(`${message}${detail}`);
      }
      await this.page.waitForTimeout(150);
    }
  }

  async visible(locator, message, timeout = TIMEOUT) {
    try {
      await locator.first().waitFor({ state: "visible", timeout });
    } catch {
      throw new Error(message);
    }
    return locator.first();
  }

  async hidden(locator, message, timeout = TIMEOUT) {
    try {
      await locator.first().waitFor({ state: "hidden", timeout });
    } catch {
      throw new Error(message);
    }
  }

  async path(pattern, message, timeout = TIMEOUT) {
    return this.until(() => pattern.test(this.pathname()) && this.pathname(), `${message} (at ${this.pathname()})`, timeout);
  }

  /* reading the page */

  pathname() {
    const url = new URL(this.page.url());
    return `${url.pathname}${url.search}`;
  }

  /** Visible text of a selector or locator, whitespace squashed. */
  async text(target = "body") {
    const locator = typeof target === "string" ? this.page.locator(target) : target;
    return squash(await locator.first().innerText());
  }

  dialog(name) {
    const dialogs = name ? this.page.getByRole("dialog", { name }) : this.page.getByRole("dialog");
    return dialogs.last();
  }

  async toasts() {
    return this.page.evaluate(() => window.__e2eToasts ?? []);
  }

  /* moving around */

  /**
   * Follows a workspace or admin nav link: the sidebar on desktop; on phones the tab bar when it has the
   * destination, else the "More" sheet.
   */
  async nav(name) {
    const exact = new RegExp(`^${escapeRegex(name)}$`);
    if (this.phone) {
      const tab = this.page.getByRole("navigation", { name: "Quick navigation" }).getByRole("link", { name: exact });
      if (await tab.count()) {
        await tab.first().click();
        return;
      }
      await this.page.getByRole("navigation", { name: "Quick navigation" }).getByRole("button", { name: /^More/ }).click();
    }
    const link = this.page.locator("[data-sidebar=sidebar]").getByRole("link", { name: exact });
    await (await this.visible(link, `no "${name}" link in the navigation`)).click();
  }

  /** "Switch experience" in the workspace or admin user menu (the sidebar footer; on phones inside "More"). */
  async switchExperience(title) {
    if (this.phone) {
      await this.page.getByRole("navigation", { name: "Quick navigation" }).getByRole("button", { name: /^More/ }).click();
    }
    const footer = this.page.locator("[data-sidebar=sidebar] [data-sidebar=footer]");
    const trigger = footer.locator("button[aria-haspopup=menu]").last();
    await (await this.visible(trigger, "no user menu in the sidebar footer")).click();
    await (await this.visible(this.page.getByRole("menuitem", { name: title }), `no "${title}" in Switch experience`)).click();
  }

  /** The workspace switcher at the top of the sidebar. */
  async switchCompany(name) {
    const header = this.page.locator("[data-sidebar=sidebar] [data-sidebar=header]");
    await (await this.visible(header.locator("button[aria-haspopup=menu]"), "no company switcher in the sidebar")).click();
    const item = this.page.getByRole("menuitem", { name: new RegExp(`^${escapeRegex(name)}`) });
    await (await this.visible(item, `no ${name} in the company switcher`)).click();
    await this.until(
      async () => (await this.text(header)).includes(name),
      `the workspace did not switch to ${name}`,
    );
  }

  /** The GoHighLevel pill in the workspace top bar; its `data-state` is synced | syncing | attention | disconnected | pending. */
  ghlPill() {
    return this.page.getByRole("button", { name: /^GoHighLevel sync:/ }).first();
  }

  /** Waits until the element is scrolled fully into view and nothing covers its centre. */
  async onScreen(locator, message) {
    await this.until(
      () =>
        locator.first().evaluate((element) => {
          const box = element.getBoundingClientRect();
          const hit = document.elementFromPoint(box.x + box.width / 2, box.y + Math.min(box.height / 2, 20));
          return box.width > 0 && box.right <= innerWidth && box.bottom <= innerHeight && (hit === element || element.contains(hit));
        }),
      message,
    );
  }

  /**
   * A pointer drag in small steps (dnd-kit needs real moves past its 6px activation distance), dropped in the
   * upper part of the target, where a column's cards are.
   */
  async drag(from, to) {
    const a = await from.boundingBox();
    const b = await to.boundingBox();
    if (!a || !b) throw new Error("drag: source or target is not on screen");
    const start = { x: a.x + a.width / 2, y: a.y + Math.min(a.height / 2, 24) };
    const end = { x: b.x + b.width / 2, y: b.y + b.height * 0.3 };
    await this.page.mouse.move(start.x, start.y);
    await this.page.mouse.down();
    await this.page.mouse.move(start.x + 8, start.y + 6, { steps: 3 });
    await this.page.mouse.move(end.x, end.y, { steps: 20 });
    await this.page.waitForTimeout(300);
    await this.page.mouse.up();
  }

  /** Picks an option of an open listbox (select or combobox popup) by its accessible name. */
  async option(name) {
    const option = this.page.getByRole("option", { name });
    await (await this.visible(option, `no option ${name} in the list`)).click();
  }
}

/* ── shared story pieces ───────────────────────────────────────────────── */

/** Closes a form sheet left open for the previous step's screenshot: any open list first, then Cancel. */
async function closeSheet(t, sheet) {
  await closeList(t);
  await sheet.getByRole("button", { name: "Cancel" }).click();
  await t.hidden(sheet, "the sheet did not close");
}

/** Closes an open select or combobox list (Escape), and waits until it has gone, so a second Escape cannot close its sheet. */
async function closeList(t) {
  const list = t.page.getByRole("listbox");
  if (!(await list.first().isVisible().catch(() => false))) return;
  await t.page.keyboard.press("Escape");
  await t.hidden(list, "the list did not close");
}

/** A board column of the pipeline, and a lead card in it. */
const column = (page, stage) => page.locator(`[data-testid=board-column][data-stage=${stage}]`);
const leadCard = (page, stage, text) => column(page, stage).locator("[data-testid=lead-card]", { hasText: text });

/* ── a. lead to cash ───────────────────────────────────────────────────── */

async function leadToCash(t) {
  const { page } = t;
  const customer = "Imogen Castellano";
  const title = "Replace the leaking 50-gallon gas water heater";
  const vendor = "Ferguson Plumbing Supply";

  await t.step("dashboard", async () => {
    await t.visible(page.getByTestId("dashboard-grid"), "the dashboard grid did not render");
    await t.visible(page.getByTestId("dashboard-new-lead"), "no New lead button on the dashboard");
  });

  await t.step("new lead from the dashboard", async () => {
    await page.getByTestId("dashboard-new-lead").click();
    const sheet = t.dialog("New lead");
    await t.visible(sheet, "the New lead sheet did not open");
    await sheet.locator("#new-lead-customer").click();
    await page.getByPlaceholder("Search customers…").fill(customer);
    await t.option(new RegExp(`Create .${escapeRegex(customer)}`));
    await sheet.locator("#new-lead-customer-phone").fill("5125550147");
    await sheet.locator("#new-lead-customer-email").fill("imogen.castellano@gmail.com");
    await sheet.getByLabel("Street address").fill("2104 Barton Hills Dr");
    await sheet.getByLabel("ZIP code").fill("78704");
    await sheet.getByRole("radio", { name: "Plumbing" }).click();
    await sheet.locator("#new-lead-service").click();
    await t.option("Water heaters");
    await sheet.locator("#new-lead-job-type").click();
    await page.getByRole("option").first().click();
    await sheet.locator("#new-lead-title").fill(title);
    await sheet.locator("#new-lead-value").fill("2600");
    await sheet.getByRole("button", { name: "Create lead" }).click();
    await t.hidden(sheet, "the New lead sheet stayed open (a validation error?)");
  });

  await t.step("pipeline: the lead is in New lead", async () => {
    await t.nav("Pipeline");
    await t.path(/^\/app\/pipeline$/, "the Pipeline link did not open the pipeline");
    await t.visible(leadCard(page, "new", customer), `${customer} is not in the New lead column`);
  });

  await t.step("drag New lead → Contacted", async () => {
    const card = leadCard(page, "new", customer).first();
    await card.scrollIntoViewIfNeeded();
    await t.drag(card, column(page, "contacted"));
    await t.visible(leadCard(page, "contacted", customer), `${customer} did not land in Contacted`);
    t.check((await leadCard(page, "new", customer).count()) === 0, `${customer} is still in New lead`);
  });

  await t.step("open the lead", async () => {
    await page.waitForTimeout(600); // a click straight after a drop is swallowed on purpose
    await leadCard(page, "contacted", customer).locator("[aria-roledescription='draggable lead']").click();
    await t.path(/^\/app\/pipeline\/lead_/, "the lead sheet did not open");
    const sheet = t.dialog(customer);
    await t.visible(sheet, `the sheet is not titled ${customer}`);
    t.check((await t.text(sheet)).includes(title), "the lead sheet does not show the job description");
    t.check(/Moved to Contacted/.test(await t.text(sheet)), "the lead sheet does not read Contacted");
  });

  await t.step("schedule a site visit: the sheet is prefilled", async () => {
    await t.dialog(customer).getByRole("link", { name: "Schedule visit" }).click();
    await t.path(/^\/app\/schedule/, "Schedule visit did not open the schedule");
    const sheet = t.dialog("New site visit");
    await t.visible(sheet, "the New site visit sheet did not open");
    const text = await t.text(sheet);
    t.check(text.includes(customer), "the customer is not prefilled");
    t.check(text.includes(title), "the lead is not prefilled");
    t.check(
      (await sheet.getByRole("radio", { name: "Plumbing" }).getAttribute("aria-checked")) === "true",
      "the trade is not prefilled with Plumbing",
    );
    t.check((await sheet.getByTestId("schedule-new-title").inputValue()).trim() !== "", "the title is not suggested");
  });

  let visitTitle = "";
  await t.step("book it: the visit is on the schedule board", async () => {
    const sheet = t.dialog("New site visit");
    visitTitle = (await sheet.getByTestId("schedule-new-title").inputValue()).trim();
    await sheet.getByRole("button", { name: "Book appointment" }).click();
    await t.hidden(sheet, "the booking sheet stayed open");
    const block = page.locator("[data-testid=schedule-block]", { hasText: visitTitle });
    await t.visible(block, `"${visitTitle}" is not on the schedule board`);
    await t.onScreen(block, "the board did not bring the new visit into view");
  });

  await t.step("pipeline: booking moved the lead to Visit scheduled", async () => {
    await t.nav("Pipeline");
    await t.visible(leadCard(page, "visit_scheduled", customer), `${customer} is not in Visit scheduled`);
  });

  await t.step("create estimate: the builder is prefilled from the lead", async () => {
    const card = leadCard(page, "visit_scheduled", customer).first();
    await card.hover();
    await card.getByTestId("lead-card-menu").click();
    await (await t.visible(page.getByRole("menuitem", { name: "Create estimate" }), "no Create estimate in the card menu")).click();
    await t.path(/^\/app\/estimates\/new\?lead=/, "Create estimate did not open the builder for the lead");
    const customerSection = page.locator("#estimate-customer");
    await t.until(async () => (await customerSection.innerText()).includes(customer), "the builder's customer is not prefilled");
    const template = page.locator("#estimate-template");
    t.check(
      (await template.getByRole("radio", { name: "Plumbing" }).getAttribute("aria-checked")) === "true",
      "the builder's trade is not prefilled with Plumbing",
    );
    await t.visible(template.getByText("Suggested"), "no template is suggested for the lead's service");
  });

  await t.step("template + a price-book item", async () => {
    const template = page.locator("#estimate-template");
    await template.locator("button[aria-pressed]", { hasText: "Suggested" }).first().click();
    await t.until(
      async () => (await template.locator("button[aria-pressed=true]").count()) === 1,
      "the template did not apply",
    );
    await page.getByRole("button", { name: "Add from price book" }).click();
    const sheet = t.dialog("Add from the price book");
    await t.visible(sheet, "the price book did not open");
    await sheet.getByRole("checkbox").first().click();
    await sheet.getByRole("button", { name: /^Add 1 item/ }).click();
    await t.hidden(sheet, "the price book stayed open");
    const lines = await page.locator("#estimate-lines").innerText();
    t.check(/On the estimate|\$/.test(lines), "no lines on the estimate");
  });

  let estimateNumber = "";
  await t.step("send: the estimate goes out", async () => {
    await page.getByTestId("estimate-send").filter({ visible: true }).first().click();
    await t.path(/^\/app\/estimates\/est_/, "sending did not open the estimate");
    await t.visible(page.getByRole("button", { name: "Mark accepted" }), "the sent estimate offers no Mark accepted");
    estimateNumber = await t.until(async () => (await t.text("main")).match(/EST-\d+/)?.[0], "no estimate number on the page");
    t.check((await t.text("main h1")).includes(title), "the estimate is not titled from the lead");
    t.check(/\bSent\b/.test(await t.text("main")), `${estimateNumber} does not read Sent`);
  });

  await t.step("pipeline: the lead moved to Estimate sent", async () => {
    await t.nav("Pipeline");
    await t.visible(leadCard(page, "estimate_sent", customer), `${customer} is not in Estimate sent`);
    const card = leadCard(page, "estimate_sent", customer).first();
    await card.hover();
    await card.getByTestId("lead-card-menu").click();
    await (await t.visible(page.getByRole("menuitem", { name: "Open estimate" }), "no Open estimate in the card menu")).click();
    await t.path(/^\/app\/estimates\/est_/, "Open estimate did not open it");
  });

  await t.step("mark accepted", async () => {
    await page.getByRole("button", { name: "Mark accepted" }).click();
    await t.visible(page.getByRole("button", { name: "Convert to job" }), "the accepted estimate offers no Convert to job");
    t.check((await t.text("main")).includes("Accepted"), `${estimateNumber} does not read Accepted`);
  });

  await t.step("convert to job", async () => {
    await page.getByRole("button", { name: "Convert to job" }).click();
    await t.path(/^\/app\/jobs\/job_/, "Convert to job did not open the job");
    await t.visible(page.getByTestId("job-summary"), "the job summary did not render");
  });

  await t.step("job: tick the current stage's tasks", async () => {
    const stage = page.locator("[data-testid=workflow-stage][data-state=current]").first();
    await t.visible(stage, "the job has no current stage");
    const stageName = (await stage.locator("button span").first().innerText()).trim();
    const boxes = stage.locator("[data-testid=job-task]");
    const count = await boxes.count();
    t.check(count > 0, `the current stage "${stageName}" has no tasks`);
    for (let i = 0; i < count; i += 1) {
      const box = boxes.nth(i);
      if ((await box.getAttribute("aria-checked")) !== "true") {
        await box.click();
        await page.waitForTimeout(250);
      }
    }
    await t.until(async () => {
      const current = page.locator("[data-testid=workflow-stage][data-state=current]").first();
      return (await current.count()) === 0 || !(await current.innerText()).startsWith(stageName);
    }, `ticking every task did not move the job past "${stageName}"`);
  });

  await t.step("log an expense on the job", async () => {
    await page.getByTestId("job-log-expense").click();
    const sheet = t.dialog("Log expense");
    await t.visible(sheet, "the Log expense sheet did not open");
    await sheet.getByTestId("expense-vendor").fill(vendor);
    await sheet.getByLabel("Amount").fill("418.50");
    await sheet.getByLabel(/^Description/).fill("Expansion tank, gas flex line and fittings");
    await sheet.getByRole("button", { name: "Log expense" }).click();
    await t.hidden(sheet, "the Log expense sheet stayed open");
    await t.until(async () => (await t.toasts()).some((toast) => toast.text === "Expense logged"), "no Expense logged toast");
  });

  await t.step("finance shows the expense", async () => {
    await t.nav("Finance");
    await t.path(/^\/app\/finance/, "the Finance link did not open Finance");
    await page.getByRole("tab", { name: "Expenses" }).click();
    await t.until(async () => {
      const text = await t.text("main");
      return text.includes(vendor) && text.includes("$418.50");
    }, `the expense at ${vendor} ($418.50) is not in Finance › Expenses`);
  });
}

/* ── the public estimator ──────────────────────────────────────────────── */

const estimatorRoot = (page) => page.locator("[data-slot=estimator]");

/**
 * From the estimator's first screen into a service: the trade tile first when the company has several
 * (`trade` matches its name, else the first), then the service card (`service`, else the first).
 * Returns the service's name.
 */
async function startEstimate(t, { trade, service } = {}) {
  const root = estimatorRoot(t.page);
  // The first screen's own section (a flow's first question can also ask "What can we help with?").
  const section = root.locator("section", { has: t.page.getByRole("heading", { name: "What can we help with?" }) });
  await t.visible(section, "the estimator's first screen did not render");
  const cards = section.locator("button");
  // Trade tiles read "3 services · from $X"; service cards read "From $X".
  if (/\bservices? · from\b/.test(await t.text(cards.first()))) {
    const tile = trade ? cards.filter({ hasText: trade }).first() : cards.first();
    await tile.click();
    await t.until(async () => !/\bservices? · from\b/.test(await t.text(section.locator("button").first())), "the trade did not open");
  }
  const hero = root.getByRole("button", { name: /^Start my estimate/ });
  if (await hero.count()) {
    const name = (await t.text(section.locator("h3").first())).trim();
    await hero.click();
    return name;
  }
  const card = service ? section.locator("button", { hasText: service }).first() : section.locator("button").first();
  const name = (await card.innerText()).split("\n").find((line) => line.trim() && !/^Most popular$/.test(line.trim()))?.trim() ?? "";
  await card.click();
  return name;
}

/**
 * Answers every question the way a hurried homeowner does: the first option of a single choice, the first
 * box of a multiple choice, the suggested number. `onQuestion` sees each heading (and may read the screen).
 */
async function answerQuestions(t, onQuestion) {
  const { page } = t;
  const root = estimatorRoot(page);
  const ready = page.getByText("Your estimate is ready");
  const SUMMARY = Symbol("summary");
  let previous = "";
  for (let asked = 0; asked < 40; asked += 1) {
    // The next question once the last one has slid away (both are on screen while they cross), or the summary.
    const heading = await t.until(async () => {
      if (await ready.isVisible()) return SUMMARY;
      const titles = await root.locator("h2[tabindex='-1']").allInnerTexts();
      const current = titles.at(-1)?.trim() ?? "";
      return titles.length === 1 && current && current !== previous ? current : "";
    }, `the estimator did not move on from "${previous || "the start"}"`);
    if (heading === SUMMARY) return;
    previous = heading;
    if (onQuestion) await onQuestion(heading);
    const radios = root.locator("[role=radiogroup] [data-option-card]");
    const boxes = root.locator("[role=group] [data-option-card]");
    if (await radios.count()) {
      await radios.first().click();
    } else {
      if (await boxes.count()) await boxes.first().click();
      await root.getByRole("button", { name: /^Continue/ }).first().click();
    }
  }
  throw new Error("the estimator never reached the summary");
}

/** Summary → contact form → sent. Returns the reference number on the thank-you screen. */
async function sendEstimate(t, person) {
  const { page } = t;
  await page.getByRole("button", { name: /^Send (my )?estimate/ }).filter({ visible: true }).first().click();
  await t.visible(page.getByRole("heading", { name: "Where should we send your estimate?" }), "the contact step did not open");
  await page.getByLabel("Full name").fill(person.name);
  await page.getByLabel("Mobile phone").fill(person.phone);
  await page.getByLabel("Email").fill(person.email);
  await page.getByLabel("Street address").fill(person.street);
  await page.getByLabel("City").fill(person.city);
  await page.getByLabel("ZIP code").fill(person.zip);
  await page.getByRole("button", { name: /^Send my estimate$/ }).click();
  await t.visible(page.getByRole("heading", { name: /your estimate is on its way/ }), "the thank-you screen did not appear");
  return t.until(async () => (await t.text(estimatorRoot(page))).match(/EST-\d+/)?.[0], "no reference number on the thank-you screen");
}

/** "2026-12-07" → /^Monday, December 7\b/ — how the technician app's week strip names a day. */
function dayPillName(dateKey) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const label = new Date(year, month - 1, day).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  return new RegExp(`^${escapeRegex(label)}\\b`);
}

/* ── b. customer → office → field ──────────────────────────────────────── */

async function customerToField(t) {
  const { page } = t;
  const homeowner = {
    name: "Renata Okafor",
    phone: "5125550186",
    email: "renata.okafor@outlook.com",
    street: "6104 Shoal Creek Blvd",
    city: "Austin",
    zip: "78757",
  };
  let service = "";
  let technician = "";
  let visitTitle = "";
  let visitDay = "";

  await t.step("estimator: choose heating & cooling and a service", async () => {
    service = await startEstimate(t, { trade: /Heating|HVAC/ });
    t.check(service !== "", "no service name on the card");
  });

  await t.step("answer every question", async () => {
    await answerQuestions(t);
    await t.visible(page.getByText("Your estimate is ready"), "the summary did not appear");
  });

  await t.step("send it: the thank-you screen, no GoHighLevel toast", async () => {
    const reference = await sendEstimate(t, homeowner);
    t.check(/^EST-\d+$/.test(reference), `odd reference "${reference}"`);
    await page.waitForTimeout(1500); // the office's sync toast would show by now
    const seen = (await t.toasts()).filter((toast) => toast.path.startsWith("/estimate"));
    t.check(seen.length === 0, `the homeowner saw a toast: ${seen.map((toast) => toast.text).join(" | ")}`);
  });

  await t.step("Open the pipeline: the lead in New lead with the calculator marker", async () => {
    await page.getByRole("link", { name: /Open the pipeline/ }).click();
    await t.path(/^\/app\/pipeline/, "Open the pipeline did not open the pipeline");
    const card = leadCard(page, "new", homeowner.name);
    await t.visible(card, `${homeowner.name} is not in New lead`);
    t.check((await card.first().locator("[title='Built in the price calculator']").count()) === 1, "the card has no calculator marker");
    await card.first().scrollIntoViewIfNeeded();
  });

  await t.step("schedule a site visit with a technician", async () => {
    const card = leadCard(page, "new", homeowner.name).first();
    await card.hover();
    await card.getByTestId("lead-card-menu").click();
    await (await t.visible(page.getByRole("menuitem", { name: "Schedule visit" }), "no Schedule visit in the card menu")).click();
    const sheet = t.dialog("New site visit");
    await t.visible(sheet, "the New site visit sheet did not open");
    t.check((await t.text(sheet)).includes(homeowner.name), "the homeowner is not prefilled");
    // Dispatch hands the visit to a technician skilled in the trade (the suggestion is the lead's owner).
    const remove = sheet.locator("[data-slot=combobox-chip-remove]");
    while (await remove.count()) await remove.first().click();
    // Named "Add people" (the field label "Assigned" wins as its accessible name).
    const people = sheet.locator("input[aria-label='Add people']");
    await people.click();
    await people.fill("Technician");
    const option = page.getByRole("option").first();
    await t.visible(option, "no technician to assign");
    // A row reads: initials (the avatar), the name, the job title.
    technician = (await option.innerText()).split("\n").map((line) => line.trim()).find((line) => line.includes(" ")) ?? "";
    t.check(technician !== "", "the first technician has no name");
    await option.click();
    await sheet.getByRole("heading", { name: "New site visit" }).click(); // closes the people list
    t.check((await t.text(sheet.locator("[data-slot=combobox-chip]"))).includes(technician), `${technician} is not assigned`);
    visitTitle = (await sheet.getByTestId("schedule-new-title").inputValue()).trim();
    await sheet.getByRole("button", { name: "Book appointment" }).click();
    await t.hidden(sheet, "the booking sheet stayed open");
  });

  await t.step("it is on /app/schedule, in the technician's column", async () => {
    await t.path(/^\/app\/schedule/, "booking did not stay on the schedule");
    visitDay = await t.until(() => new URL(page.url()).searchParams.get("date"), "the schedule did not jump to the visit's day");
    const block = page.locator("[data-testid=schedule-block]", { hasText: visitTitle });
    await t.visible(block, `"${visitTitle}" is not on the board`);
    await t.onScreen(block, "the board did not bring the new visit into view");
    const inColumn = await page.evaluate(
      ({ name, title }) => {
        const headers = [...document.querySelectorAll("[data-testid=schedule-column-header]")];
        const columns = [...document.querySelectorAll("[data-testid=schedule-column]")];
        const index = headers.findIndex((header) => header.textContent?.includes(name));
        return index >= 0 && (columns[index]?.textContent ?? "").includes(title);
      },
      { name: technician, title: visitTitle },
    );
    t.check(inColumn, `the visit is not in ${technician}'s column`);
  });

  await t.step("the technician app, signed in as that technician", async () => {
    await t.switchExperience("Technician app");
    await t.path(/^\/field/, "Switch experience did not open the technician app");
    await page.getByRole("combobox", { name: "Signed in as" }).first().click();
    // Options read "AB Abby Brennan · Maintenance Technician" (initials first).
    await t.option(new RegExp(`\\b${escapeRegex(technician)}\\b`));
    await t.until(
      async () => (await t.text(page.getByRole("combobox", { name: "Signed in as" }).first())).includes(technician),
      `could not sign in as ${technician}`,
    );
  });

  await t.step("their /field/schedule shows the visit", async () => {
    const phone = page.locator("[data-slot=phone-frame]");
    await phone.getByRole("link", { name: /^Schedule/ }).last().click();
    await t.path(/^\/field\/schedule/, "the Schedule tab did not open");
    const pill = phone.getByRole("button", { name: dayPillName(visitDay) });
    if (!(await pill.count())) await phone.getByRole("button", { name: "Next week" }).click();
    await (await t.visible(pill, `no ${visitDay} in the week strip`)).click();
    await t.until(async () => (await t.text(phone)).includes(homeowner.name), `${homeowner.name}'s visit is not on ${technician}'s schedule`);
  });
}

/* ── c. technician → office ────────────────────────────────────────────── */

/** "Post-visit thank-you" style rows: runs in the last 30 days of the workflow whose trigger is `trigger`. */
async function workflowRuns(t, trigger) {
  const card = t.page.locator("[data-slot=card]", { hasText: trigger });
  await t.visible(card, `no workflow triggered "${trigger}"`);
  const text = await t.text(card);
  const runs = /([\d,]+)\s*runs · 30 days/.exec(text);
  return runs ? Number(runs[1].replace(/,/g, "")) : 0;
}

/** Today's next stop of the signed-in technician, if it is a site visit nobody has set off for yet. */
async function upcomingVisitCard(t) {
  const card = t.page.getByRole("region", { name: "Next stop" });
  await t.until(async () => (await card.count()) > 0 || (await t.page.getByText(/Nothing scheduled|That's a wrap/).count()) > 0, "Today did not render");
  if (!(await card.count())) return undefined;
  const text = await t.text(card);
  return text.startsWith("Next stop") && text.includes("Site visit ·") ? card : undefined;
}

/** Statuses a stop can show on the agenda once someone has acted on it. */
const STARTED_OR_CLOSED = /\b(Done|En route|In progress|Cancelled|No-show|No show)\b/;

/**
 * My schedule, day by day from today: the first site visit nobody has set off for. Opens it and returns the
 * customer's name, or "" when the next two weeks have none.
 */
async function openNextVisitOnSchedule(t) {
  const { page } = t;
  await page.getByRole("link", { name: /^Schedule/ }).last().click();
  await t.path(/^\/field\/schedule/, "the Schedule tab did not open");
  const pills = page.locator("section[aria-label=Week] ol button");
  for (let hop = 0; hop < 14; hop += 1) {
    await page.waitForTimeout(300);
    const rows = page.locator("a[href^='/field/visits/']").filter({ hasText: "Site visit" });
    for (let i = 0; i < (await rows.count()); i += 1) {
      // A row: start, end, "Site visit" (and its status once acted on), the title, "Customer · address".
      const lines = (await rows.nth(i).innerText()).split("\n").map((line) => line.trim()).filter(Boolean);
      if (!STARTED_OR_CLOSED.test(lines.join(" "))) {
        const customer = lines.at(-1)?.split(" · ")[0] ?? "";
        await rows.nth(i).click();
        await t.path(/^\/field\/visits\//, "the visit did not open");
        return customer;
      }
    }
    const selected = await pills.evaluateAll((buttons) => buttons.findIndex((button) => button.getAttribute("aria-pressed") === "true"));
    if (selected >= 0 && selected < 6) {
      await pills.nth(selected + 1).click();
    } else {
      await page.getByRole("button", { name: "Next week" }).click();
      await pills.first().click();
    }
  }
  return "";
}

async function technicianToOffice(t) {
  const { page } = t;
  const trigger = "When a site visit is completed";
  let runsBefore = 0;
  let customer = "";
  /** Where the stop's lifecycle buttons are: Today's next-stop card, or the visit screen's footer. */
  let stop = page.getByRole("region", { name: "Next stop" });
  let onToday = true;

  await t.step("office: the post-visit workflow's runs", async () => {
    await t.path(/^\/app\/automations/, "did not start on Automations");
    runsBefore = await workflowRuns(t, trigger);
  });

  await t.step("the technician app on the phone", async () => {
    await t.switchExperience("Technician app");
    await t.path(/^\/field$/, "Switch experience did not open the technician app");
    await t.visible(page.getByRole("heading", { level: 1 }), "Today did not render");
  });

  await t.step("the next stop that is a site visit", async () => {
    let card = await upcomingVisitCard(t);
    if (!card) {
      // Not this technician's: look through the crew for one whose next stop is a site visit still ahead.
      const persona = page.getByRole("combobox", { name: "Technician persona" });
      const choose = async (index) => {
        await page.getByRole("link", { name: /^Profile/ }).last().click();
        const option = page.getByRole("option").nth(index);
        // The Profile screen is still settling right after the tab opens: click until the list is up.
        await t.until(async () => {
          if (!(await option.isVisible())) await persona.click();
          return option.isVisible();
        }, "the technician persona list did not open");
        const count = await page.getByRole("option").count();
        // Centred in the scrolling list, clear of its scroll arrows.
        await option.evaluate((element) => element.scrollIntoView({ block: "center" }));
        await option.click();
        return count;
      };
      const count = await choose(0);
      for (let i = 1; i <= count && !card; i += 1) {
        await page.getByRole("link", { name: /^Today/ }).last().click();
        card = await upcomingVisitCard(t);
        if (!card && i < count) await choose(i);
      }
      if (!card) {
        // Late in the day nobody has one left: the field app's own technician takes the next one on their schedule.
        await choose(0);
        customer = await openNextVisitOnSchedule(t);
        t.check(customer !== "", "no site visit ahead on the technician's schedule");
        stop = page.locator("[data-slot=field-screen-footer]");
        onToday = false;
        return;
      }
    }
    customer = (await t.text(card.locator("h2"))).trim();
  });

  await t.step("On my way", async () => {
    await stop.getByRole("button", { name: "On my way" }).click();
    if (onToday) await t.until(async () => (await t.text(stop)).startsWith("En route"), "the stop is not En route");
    else await t.visible(stop.getByRole("button", { name: /^Start/ }), "the visit offers no Start after On my way");
  });

  await t.step("Start", async () => {
    await stop.getByRole("button", { name: /^Start/ }).click();
    if (onToday) await t.until(async () => (await t.text(stop)).startsWith("In progress"), "the stop is not In progress");
    else await t.visible(page.getByRole("button", { name: /Complete visit/ }), "the visit offers no Complete visit after Start");
  });

  await t.step("complete the visit: checklist", async () => {
    if (onToday) {
      await stop.getByRole("link", { name: /^Complete/ }).click();
      await t.path(/^\/field\/visits\//, "Complete did not open the visit");
    }
    await page.getByRole("button", { name: /Complete visit/ }).first().click();
    const boxes = page.getByRole("checkbox");
    await t.visible(boxes, "the checklist step has no items");
    const count = await boxes.count();
    for (let i = 0; i < count; i += 1) {
      if ((await boxes.nth(i).getAttribute("aria-checked")) !== "true") await boxes.nth(i).click();
    }
    await page.getByRole("button", { name: /^Next/ }).click();
  });

  await t.step("findings", async () => {
    const phrases = page.getByRole("list", { name: "Suggested phrases" }).getByRole("button");
    await (await t.visible(phrases, "no suggested phrases for the summary")).click();
    await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
    await page.getByRole("button", { name: /^Next/ }).click();
  });

  await t.step("a photo", async () => {
    await page.getByRole("button", { name: /^Add photo/ }).first().click();
    const sheet = page.getByRole("dialog", { name: "Add photo" });
    await t.visible(sheet, "the photo sheet did not open");
    await sheet.getByRole("radio", { name: "Before" }).click();
    await sheet.getByPlaceholder(/What it shows/).fill("Existing equipment data plate");
    await sheet.getByRole("button", { name: "Add photo" }).click();
    await t.hidden(sheet, "the photo sheet stayed open");
    await page.getByRole("button", { name: /^Next/ }).click();
  });

  await t.step("next step: the customer is deciding", async () => {
    await (await t.visible(page.getByRole("radio", { name: /Customer is deciding/ }), "no next-step choices")).click();
    await page.getByRole("button", { name: /^Next/ }).click();
  });

  await t.step("review and submit", async () => {
    await page.getByRole("button", { name: /Submit visit/ }).click();
    await t.visible(page.getByText("Visit completed").first(), "no Visit completed screen");
    await t.until(async () => /Synced to GoHighLevel/.test(await t.text()), "the success screen never says Synced to GoHighLevel");
    // Its rows tick one by one: wait for the last (the workflow and the office's next action).
    await t.until(async () => (await page.getByRole("status", { name: "Loading" }).count()) === 0, "the success screen kept spinning");
  });

  await t.step("office: Settings › Integrations sync log", async () => {
    await page.getByRole("link", { name: /Back to today/ }).click();
    await t.path(/^\/field$/, "Back to today did not open Today");
    await page.getByRole("link", { name: /^Profile/ }).last().click();
    await page.getByRole("link", { name: /^Company workspace/ }).click();
    await t.path(/^\/app$/, "the Company workspace link did not open the office");
    await t.nav("Settings");
    await page.getByRole("navigation", { name: "Settings" }).getByRole("link", { name: /Integrations/ }).first().click();
    await t.path(/^\/app\/settings\/integrations/, "Integrations did not open");
    const log = page.locator("#ghl-sync-log");
    await log.scrollIntoViewIfNeeded();
    await t.until(async () => (await t.text(log)).includes(`Site visit for ${customer} completed`), `the sync log has no "Site visit for ${customer} completed"`);
    await t.until(async () => (await t.text(log)).includes(`started for ${customer}`), `the sync log has no workflow started for ${customer}`);
    await log.getByText(`Site visit for ${customer} completed`).first().scrollIntoViewIfNeeded();
  });

  await t.step("Automations: the post-visit workflow ran once more", async () => {
    await t.nav("Automations");
    await t.path(/^\/app\/automations/, "Automations did not open");
    const runs = await workflowRuns(t, trigger);
    t.check(runs === runsBefore + 1, `runs went ${runsBefore} → ${runs}, not up by one`);
    await t.page.locator("[data-slot=card]", { hasText: trigger }).first().scrollIntoViewIfNeeded();
  });

  await t.step("the lead's next action follows the recommendation", async () => {
    await t.nav("Pipeline");
    await t.path(/^\/app\/pipeline/, "Pipeline did not open");
    await page.getByPlaceholder("Search leads").fill(customer);
    const card = page.locator("[data-testid=lead-card]", { hasText: customer }).first();
    await (await t.visible(card, `no lead for ${customer}`)).locator("[aria-roledescription='draggable lead']").click();
    const sheet = t.dialog(customer);
    await t.visible(sheet, "the lead sheet did not open");
    const nextAction = sheet.getByRole("textbox", { name: /^Next action/ });
    await t.until(async () => (await nextAction.inputValue()) === "Check in with customer", `the next action is not "Check in with customer"`);
    await nextAction.scrollIntoViewIfNeeded();
  });
}

/* ── d. admin → workspace ──────────────────────────────────────────────── */

/** The company page's Industries tab, and a module's tile on it. */
const moduleTile = (page, moduleId) => page.locator(`article[data-module=${moduleId}]`);
/** A company's row in the admin console's company table (the whole row opens it). */
const companyRow = (page, name) => page.locator("main tr", { hasText: name }).first();
/** The company page's own "Open workspace" (the top bar's is a menu of every company). */
const openWorkspace = (page) => page.locator("main button:not([aria-haspopup])", { hasText: "Open workspace" }).first();

async function openIndustriesTab(t) {
  await t.page.getByRole("tab", { name: /^Industries/ }).click();
  await t.visible(moduleTile(t.page, "hvac"), "the Industries tab did not open");
}

async function adminToWorkspace(t) {
  const { page } = t;
  const company = "Northwind Heating & Air";

  await t.step("admin: activate Plumbing for Northwind", async () => {
    await openIndustriesTab(t);
    const toggle = page.getByRole("switch", { name: `Plumbing for ${company}` });
    t.check((await toggle.getAttribute("aria-checked")) !== "true", "Plumbing is already active");
    await toggle.click();
    await t.until(async () => (await toggle.getAttribute("aria-checked")) === "true", "the Plumbing switch did not turn on");
    await t.visible(moduleTile(page, "plumbing").getByText("Service lines"), "the Plumbing tile did not open its service lines");
  });

  await t.step("Open workspace: Plumbing in the sidebar's Industries", async () => {
    await openWorkspace(page).click();
    await t.path(/^\/app$/, "Open workspace did not open the workspace");
    const sidebar = page.locator("[data-sidebar=sidebar]");
    await t.until(async () => (await t.text(sidebar)).includes(company), "the workspace is not Northwind's");
    const industries = sidebar.locator("[data-sidebar=group]", { hasText: "Industries" });
    await t.until(async () => /HVAC/.test(await t.text(industries)) && /Plumbing/.test(await t.text(industries)), "the sidebar's Industries do not list HVAC and Plumbing");
  });

  await t.step("the New lead form offers Plumbing", async () => {
    await page.getByTestId("dashboard-new-lead").click();
    const sheet = t.dialog("New lead");
    await t.visible(sheet, "the New lead sheet did not open");
    const trades = (await sheet.getByRole("radio").allInnerTexts()).map((text) => text.split("\n")[0]);
    t.check(trades.join(",") === "HVAC,Plumbing", `the trades are ${trades.join(", ")}`);
    await sheet.getByRole("radio", { name: "Plumbing" }).click();
    await sheet.locator("#new-lead-service").click();
    await t.visible(page.getByRole("option", { name: "Water heaters" }), "Plumbing's services are not offered");
  });

  await t.step("Settings › Industries & services lists Plumbing", async () => {
    await closeSheet(t, t.dialog("New lead"));
    await t.nav("Settings");
    await page.getByRole("navigation", { name: "Settings" }).getByRole("link", { name: /Industries & services|Services/ }).first().click();
    await t.path(/^\/app\/settings\/services/, "Industries & services did not open");
    const services = page.locator("[data-testid=service-category]");
    await t.until(async () => (await t.text("main")).includes("Water heaters"), "Plumbing's service lines are not listed");
    t.check((await services.count()) > 6, "fewer service lines than HVAC and Plumbing together");
  });

  await t.step("admin: deactivate Plumbing again", async () => {
    await t.switchExperience("Platform admin");
    await t.path(/^\/admin/, "Switch experience did not open the admin console");
    await t.nav("Companies");
    await companyRow(page, company).click();
    await t.path(/^\/admin\/companies\/co_northwind/, "Northwind's page did not open");
    await openIndustriesTab(t);
    await page.getByRole("switch", { name: `Plumbing for ${company}` }).click();
    const confirm = page.getByRole("alertdialog").or(page.getByRole("dialog")).last();
    await t.visible(confirm, "turning Plumbing off did not ask first");
    await confirm.getByRole("button", { name: /Deactivate|Turn off|Remove/ }).last().click();
    await t.until(
      async () => (await page.getByRole("switch", { name: `Plumbing for ${company}` }).getAttribute("aria-checked")) !== "true",
      "Plumbing is still active",
    );
  });

  await t.step("the workspace is HVAC only again", async () => {
    await openWorkspace(page).click();
    await t.path(/^\/app$/, "Open workspace did not open the workspace");
    const industries = page.locator("[data-sidebar=sidebar] [data-sidebar=group]", { hasText: "Industries" });
    // A one-trade company's sidebar lists just that trade.
    await t.until(async () => !(await industries.count()) || !/Plumbing/.test(await t.text(industries)), "Plumbing is still in the sidebar");
  });
}

/* ── e. service scope ──────────────────────────────────────────────────── */

const PEAK_KEPT = ["Bathroom remodels", "Kitchen remodels"];
const PEAK_DROPPED = ["Flooring & tile", "Basement finishing", "Interior carpentry & built-ins", "Small additions"];

async function serviceScope(t) {
  const { page } = t;
  const company = "Peak Roofing & Exteriors";
  const tile = moduleTile(page, "renovation");

  await t.step("admin: narrow Peak's Renovation to bathroom + kitchen", async () => {
    await openIndustriesTab(t);
    await tile.getByRole("button", { name: /Choose|Change/ }).click();
    const popover = page.locator("[data-slot=popover-popup]").last();
    await t.visible(popover, "the service-lines chooser did not open");
    for (const name of PEAK_DROPPED) await popover.getByText(name, { exact: true }).click();
    await popover.getByRole("button", { name: "Apply" }).click();
    await t.until(async () => {
      const text = await t.text(tile);
      return text.includes("Bathroom remodels and Kitchen remodels") && text.includes("2 of 6");
    }, "the tile does not read Bathroom remodels and Kitchen remodels · 2 of 6");
  });

  await t.step("Peak's New lead form offers only those", async () => {
    await openWorkspace(page).click();
    await t.path(/^\/app$/, "Open workspace did not open the workspace");
    await t.until(async () => (await t.text("[data-sidebar=sidebar]")).includes(company), "the workspace is not Peak's");
    await page.getByTestId("dashboard-new-lead").click();
    const sheet = t.dialog("New lead");
    await t.visible(sheet, "the New lead sheet did not open");
    const renovation = sheet.getByRole("radio", { name: "Renovation" });
    t.check((await t.text(sheet)).includes("Bathroom remodels and Kitchen remodels"), "the Renovation tile does not describe its two lines");
    await renovation.click();
    await sheet.locator("#new-lead-service").click();
    await t.visible(page.getByRole("option").first(), "no services listed");
    const options = (await page.getByRole("option").allInnerTexts()).map((text) => text.trim());
    t.check(options.join(",") === PEAK_KEPT.join(","), `the services are ${options.join(", ")}`);
  });

  await t.step("Settings › Industries & services lists only those", async () => {
    await closeSheet(t, t.dialog("New lead"));
    await t.nav("Settings");
    await page.getByRole("navigation", { name: "Settings" }).getByRole("link", { name: /Industries & services|Services/ }).first().click();
    await t.path(/^\/app\/settings\/services/, "Industries & services did not open");
    const text = await t.until(async () => {
      const main = await t.text("main");
      return main.includes("Kitchen remodels") && main;
    }, "Kitchen remodels is not listed");
    const leaked = PEAK_DROPPED.filter((name) => text.includes(name));
    t.check(leaked.length === 0, `still listed: ${leaked.join(", ")}`);
  });

  await t.step("the public estimator offers only those", async () => {
    await t.switchExperience("Customer estimator");
    await t.path(/^\/estimate\/peak-roofing-exteriors/, "Switch experience did not open Peak's estimator");
    const root = estimatorRoot(page);
    await t.visible(root.getByRole("heading", { name: "What can we help with?" }), "the estimator did not render");
    await root.locator("section button", { hasText: /Remodel|Renovation/ }).first().click();
    await t.until(async () => /Start my estimate|From \$/.test(await t.text(root)), "Renovation's services did not open");
    const text = await t.text(root);
    const leaked = ["basement", "flooring", "floor", "addition", "built-in", "carpentry"].filter((word) => text.toLowerCase().includes(word));
    t.check(leaked.length === 0, `the estimator still offers: ${leaked.join(", ")}`);
    t.check(/bath/i.test(text) && /kitchen/i.test(text), "the estimator does not offer both bathroom and kitchen");
  });

  await t.step("admin: restore every service line", async () => {
    await page.getByRole("button", { name: /^Prototype$/ }).filter({ visible: true }).first().click();
    await page.getByRole("link", { name: "Back to launcher" }).click();
    await t.path(/^\/$/, "Back to launcher did not open the launcher");
    await page.getByRole("link", { name: "platform admin", exact: true }).click();
    await t.path(/^\/admin\/companies/, "the launcher's platform admin link did not open Companies");
    await companyRow(page, company).click();
    await t.path(/^\/admin\/companies\/co_peak/, "Peak's page did not open");
    await openIndustriesTab(t);
    await tile.getByRole("button", { name: "All lines" }).click();
    await t.until(async () => (await t.text(tile)).includes("All 6 service lines"), "Renovation is not back to all 6 service lines");
  });
}

/* ── f. new tenant ─────────────────────────────────────────────────────── */

/** Text that gives away a broken empty state. */
const BROKEN_VALUES = /\bNaN\b|\bundefined\b|\bnull\b|Infinity|Invalid Date|\$-0\b/;

async function newTenant(t) {
  const { page } = t;
  const name = "Riverbend Bath Studio";

  await t.step("New company wizard: company and plan", async () => {
    await page.getByRole("button", { name: "New company" }).first().click();
    const dialog = page.locator("[data-slot=dialog-popup]").last();
    await t.visible(dialog, "the wizard did not open");
    await dialog.getByPlaceholder("Desert Bath & Remodel", { exact: true }).fill(name);
    await dialog.getByPlaceholder("Scottsdale", { exact: true }).fill("Boise");
    await dialog.getByPlaceholder("AZ", { exact: true }).fill("ID");
    await dialog.getByPlaceholder("desertbathaz.com", { exact: true }).fill("riverbendbath.com");
    await dialog.getByPlaceholder("Elena Marsh", { exact: true }).fill("Nadia Ferreira");
    await dialog.getByPlaceholder("elena@desertbathaz.com", { exact: true }).fill("nadia@riverbendbath.com");
    await dialog.getByRole("button", { name: "Continue" }).click();
    await dialog.getByText("Starter", { exact: true }).click();
    await dialog.getByRole("button", { name: "Continue" }).click();
  });

  await t.step("industries: renovation, bathroom remodels only", async () => {
    const dialog = page.locator("[data-slot=dialog-popup]").last();
    await dialog.getByText("Renovation", { exact: true }).first().click();
    await dialog.getByText("Choose service lines").click();
    await dialog.getByText("Bathroom remodels", { exact: true }).click();
    await t.until(async () => /Bathroom remodels only/.test(await t.text(dialog)), "the wizard does not read Bathroom remodels only");
    await dialog.getByRole("button", { name: "Continue" }).click();
  });

  await t.step("skip GoHighLevel, review, create", async () => {
    const dialog = page.locator("[data-slot=dialog-popup]").last();
    await dialog.getByRole("button", { name: "Continue" }).click();
    await t.visible(dialog.getByRole("button", { name: "Create company" }), "no review step");
    await dialog.getByRole("button", { name: "Create company" }).click();
    await t.path(/^\/admin\/companies\/co_riverbend/, "creating did not open the new company");
    const text = await t.text("main");
    t.check(text.includes(name), "the company page does not show the new company");
    t.check(!BROKEN_VALUES.test(text), `broken value on the company page: ${text.match(BROKEN_VALUES)?.[0]}`);
  });

  const screens = [
    { name: "dashboard", nav: "Dashboard", path: /^\/app$/, empty: true },
    { name: "pipeline", nav: "Pipeline", path: /^\/app\/pipeline/, empty: true },
    { name: "schedule", nav: "Schedule", path: /^\/app\/schedule/, empty: true },
    { name: "finance", nav: "Finance", path: /^\/app\/finance/, empty: true },
    { name: "settings", nav: "Settings", path: /^\/app\/settings/, empty: false },
  ];
  await t.step("its workspace opens empty", async () => {
    await openWorkspace(page).click();
    await t.path(/^\/app$/, "Open workspace did not open the workspace");
    await t.until(async () => (await t.text("[data-sidebar=sidebar]")).includes(name), "the workspace is not the new company's");
  });
  for (const screen of screens) {
    await t.step(`${screen.name}: a designed empty state, no NaN`, async () => {
      if (screen.name !== "dashboard") await t.nav(screen.nav);
      await t.path(screen.path, `${screen.nav} did not open`);
      await page.waitForTimeout(400);
      // The shared Empty, or the pipeline's per-column hints.
      const designed = page.locator("main [data-slot=empty], main [data-testid=column-hint]");
      if (screen.empty) await t.visible(designed, `${screen.nav} shows no designed empty state`);
      const text = await t.text("main");
      t.check(!BROKEN_VALUES.test(text), `broken value on ${screen.nav}: ${text.match(BROKEN_VALUES)?.[0]}`);
      t.check(!/kitchen/i.test(text), `${screen.nav} mentions kitchens`);
    });
  }
}

/* ── g. GoHighLevel states ─────────────────────────────────────────────── */

/** A Private Integration Token for the simulated GoHighLevel: any token-shaped text passes. */
const TEST_TOKEN = "pit-e2e00000-0000-4000-8000-000000000001";

async function runWizard(t, finishLabel) {
  const { page } = t;
  const dialog = page.getByRole("dialog", { name: /(Connect|Reconnect) GoHighLevel/ });
  await t.visible(dialog, "the GoHighLevel wizard did not open");
  await dialog.getByTestId("ghl-wizard-next").click(); // sub-account (prefilled)
  await dialog.getByPlaceholder(/^pit-/).fill(TEST_TOKEN);
  await dialog.getByTestId("ghl-wizard-next").click(); // token
  await t.until(async () => (await dialog.getByTestId("ghl-wizard-next").isEnabled()), "the connection test did not pass", 20_000);
  await dialog.getByTestId("ghl-wizard-next").click(); // test
  await dialog.getByTestId("ghl-wizard-next").click(); // map
  await dialog.getByRole("button", { name: finishLabel }).click();
  await t.hidden(dialog, "the wizard did not close");
}

async function ghlStates(t) {
  const { page } = t;

  await t.step("Harbor: not connected", async () => {
    await t.visible(page.getByTestId("ghl-connect"), "Harbor's integrations page offers no Connect");
    await t.until(async () => (await t.ghlPill().getAttribute("data-state")) === "pending", "the top-bar pill does not read Not connected");
  });

  await t.step("connect through the wizard: the pill turns green", async () => {
    await page.getByTestId("ghl-connect").click();
    await runWizard(t, "Connect and sync");
    await t.until(async () => (await t.ghlPill().getAttribute("data-state")) === "synced", "the top-bar pill did not turn green (synced)");
  });

  await t.step("Evergreen: disconnected", async () => {
    await t.switchCompany("Evergreen Comfort Systems");
    await t.until(async () => (await t.ghlPill().getAttribute("data-state")) === "disconnected", "Evergreen's pill does not read Disconnected");
  });

  let moved = "";
  await t.step('an action: "Saved — sync queued"', async () => {
    await t.nav("Pipeline");
    await t.path(/^\/app\/pipeline/, "Pipeline did not open");
    const card = column(page, "new").locator("[data-testid=lead-card]").first();
    await t.visible(card, "Evergreen has no New lead to move");
    moved = (await card.innerText()).split("\n")[0].trim();
    await card.hover();
    await card.getByTestId("lead-card-menu").click();
    await page.getByRole("menuitem", { name: /Move to/ }).click();
    await (await t.visible(page.getByRole("menuitem", { name: /^Contacted/ }), "no Contacted in Move to")).click();
    await t.until(async () => (await t.toasts()).some((toast) => toast.text === "Saved — sync queued"), 'no "Saved — sync queued" toast');
  });

  await t.step("the sync log shows it queued", async () => {
    await t.nav("Settings");
    await page.getByRole("navigation", { name: "Settings" }).getByRole("link", { name: /Integrations/ }).first().click();
    await t.path(/^\/app\/settings\/integrations/, "Integrations did not open");
    const log = page.locator("#ghl-sync-log");
    await log.scrollIntoViewIfNeeded();
    const row = log.locator("tr, li").filter({ hasText: `${moved} moved to Contacted` }).first();
    await t.visible(row, `the sync log has no "${moved} moved to Contacted"`);
    t.check(/Queued/i.test(await t.text(row)), "the moved lead's sync event is not queued");
  });

  // A billing suspension pauses sync until the account is reactivated — reconnecting alone does not resume it.
  await t.step("a suspended workspace cannot send its queue", async () => {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    const card = page.getByTestId("ghl-connection-card");
    await t.visible(card.getByText(/paused while this workspace is suspended/i).first(), "the connection card does not say sync is paused");
    t.check(await card.getByRole("button", { name: "Reconnect" }).first().isDisabled(), "Reconnect is offered while the workspace is suspended");
  });

  await t.step("reactivate Evergreen in the admin console", async () => {
    // The suspended workspace's banner links to the company in the admin console.
    await page.getByRole("link", { name: "Manage in admin" }).first().click();
    await t.path(/^\/admin\/companies\/co_evergreen/, "Manage in admin did not open Evergreen in the admin console");
    await page.locator("main").getByRole("button", { name: "More actions" }).first().click();
    await (await t.visible(page.getByRole("menuitem", { name: "Reactivate company" }), "no Reactivate company in More actions")).click();
    await (await t.visible(page.getByRole("alertdialog").getByRole("button", { name: "Reactivate company" }), "no Reactivate confirm")).click();
    await t.until(
      async () => (await t.toasts()).some((toast) => toast.text === "Evergreen Comfort Systems reactivated"),
      'no "Evergreen Comfort Systems reactivated" toast',
    );
    await openWorkspace(page).click();
    await t.path(/^\/app$/, "Open workspace did not open the workspace");
    // Reactivating does not bring back a revoked token: the connection is still down until it is reconnected.
    await t.until(async () => (await t.ghlPill().getAttribute("data-state")) === "disconnected", "Evergreen's pill does not read Disconnected after reactivating");
    await t.nav("Settings");
    await page.getByRole("navigation", { name: "Settings" }).getByRole("link", { name: /Integrations/ }).first().click();
    await t.path(/^\/app\/settings\/integrations/, "Integrations did not open");
  });

  await t.step("reconnect and send the queue", async () => {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.getByTestId("ghl-connection-card").getByRole("button", { name: "Reconnect" }).first().click();
    await runWizard(t, "Reconnect and sync");
    const send = page.getByTestId("ghl-send-queue");
    await t.visible(send, "the reconnected card does not offer to send the queue");
    await send.click();
    await t.hidden(send, "the queue was not sent");
    const row = page.locator("#ghl-sync-log").locator("tr, li").filter({ hasText: `${moved} moved to Contacted` }).first();
    await t.until(async () => /\bSynced\b/.test(await t.text(row)), `"${moved} moved to Contacted" did not sync once the queue went out`);
    await t.until(async () => (await t.ghlPill().getAttribute("data-state")) === "synced", "the pill did not turn green after the queue went out");
    await row.scrollIntoViewIfNeeded();
  });
}

/* ── h. calculator builder ─────────────────────────────────────────────── */

/** The dollar amounts in a piece of text, in order. */
const amounts = (text) => [...text.matchAll(/\$[\d,]+/g)].map((match) => match[0]);
const money = (value) => `$${value.toLocaleString("en-US")}`;
/** "$5,350 – $6,550" from a running-estimate block, leaving out the "+$750" a change flashes beside it. */
const rangeIn = (text) => amounts(text.replace(/Price change:\s*\S+/g, "").replace(/[+−-]\$[\d,]+/g, "")).slice(0, 2).join(" – ");

async function calculatorBuilder(t) {
  const { page } = t;
  const preview = page.locator("[data-slot=phone-frame]");
  const previewRange = async () => rangeIn(await t.text(preview.locator("[data-slot=estimator-price-bar]")));
  let service = "";
  let before = "";
  let after = "";
  let price = 0;

  await t.step("the builder and its live preview", async () => {
    await t.visible(page.getByRole("heading", { name: "Price calculator" }), "the builder did not render");
    service = await page.getByRole("textbox", { name: /^Name/ }).first().inputValue();
    before = await t.until(previewRange, "the preview shows no running estimate");
  });

  await t.step("change the base price: the preview follows", async () => {
    const field = page.getByRole("textbox", { name: /^Base price/ }).first();
    price = Number((await field.inputValue()).replace(/[^\d]/g, "")) + 750;
    await field.fill(String(price));
    await field.press("Tab");
    after = await t.until(async () => {
      const first = await previewRange();
      await page.waitForTimeout(400); // the figures roll to their new values
      const second = await previewRange();
      return first === second && second !== before ? second : "";
    }, `the preview still shows ${before}`);
  });

  await t.step("View live page: the homeowner sees the new price", async () => {
    await page.getByRole("link", { name: "View live page" }).first().click();
    await t.path(/^\/estimate\/summit-home-services/, "View live page did not open the estimator");
    const started = await startEstimate(t, { service });
    t.check(started === service, `opened "${started}", not "${service}"`);
    const root = estimatorRoot(page);
    await t.until(async () => (await t.text(root)).includes(money(price)), `the live estimate does not show the new base price ${money(price)}`);
    const panel = root.locator("[data-slot=card]", { hasText: "Your estimate" }).first();
    await t.until(async () => rangeIn(await t.text(panel)) === after, `the live page's range is not the preview's ${after}`);
  });
}

/* ── i. the client's three scenarios, read literally ───────────────────── */

/**
 * Every industry module's names — services, job types, templates, price-book items, calculator flows,
 * workflow stages — read from the app's own catalog through Vite's module loader (as scripts/run-ts.mjs
 * does), so the check follows the catalog instead of a hand-kept list.
 */
async function loadModules() {
  const { createServer } = await import("vite");
  const server = await createServer({
    configFile: false,
    root: ROOT,
    appType: "custom",
    logLevel: "error",
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    resolve: { alias: { "@": join(ROOT, "src") } },
  });
  try {
    const { MODULES } = await server.ssrLoadModule("/src/data/modules/index.ts");
    return MODULES.map((mod) => ({
      id: mod.id,
      name: mod.name,
      /** What a company running this module may show: everything it is made of, as text. */
      corpus: JSON.stringify(mod).toLowerCase(),
      names: [
        ...mod.serviceCategories.map((category) => category.name),
        ...mod.serviceCategories.flatMap((category) => category.jobTypes.map((jobType) => jobType.name)),
        ...mod.estimateTemplates.map((template) => template.name),
        ...mod.priceBook.map((item) => item.name),
        ...(mod.calculator?.services ?? []).map((service) => service.name),
        ...mod.workflow.map((stage) => stage.name),
      ],
    }));
  } finally {
    await server.close();
  }
}

/** Runs in the page: its text, and the short labels that carry module identity (badges, dots, options, tiles, tabs). */
function readPage() {
  const labels = (selector, attribute) =>
    [...document.querySelectorAll(selector)]
      .map((element) => (attribute ? element.getAttribute(attribute) : element.textContent) ?? "")
      .map((label) => label.replace(/\s+/g, " ").trim())
      .filter(Boolean);
  return {
    text: document.body.innerText,
    labels: [
      ...labels("[data-slot=badge]"),
      ...labels("[data-slot=module-dot]", "aria-label"),
      ...labels("[role=option]"),
      ...labels("[role=radio]"),
      ...labels("[role=tab]"),
      ...labels("[data-testid=industry-switch-item]"),
    ],
  };
}

/** One hit: where, and the line it is in. */
function hitsIn(screens, pattern) {
  const hits = [];
  for (const { screen, text } of screens) {
    for (const line of text.split("\n")) {
      pattern.lastIndex = 0;
      const match = pattern.exec(line);
      if (match) hits.push({ screen, word: match[0], sentence: line.trim().slice(0, 180) });
    }
  }
  // The same sentence on the same screen once.
  return hits.filter((hit, index) => hits.findIndex((other) => other.screen === hit.screen && other.sentence === hit.sentence) === index);
}

const describeHits = (hits) => hits.map((hit) => `${hit.screen}: “${hit.sentence}” (${hit.word})`);

/**
 * Luxe sells bathroom remodels only: none of these words, as words (plurals and “cabinetry” count;
 * “additional” is a different word).
 */
const LUXE_FORBIDDEN = /\b(kitchens?|cabinets?|cabinetry|countertops?|basements?|flooring|hardwood|sunrooms?|additions?|garages?)\b/i;

/**
 * Walks one company the way a demo does: every workspace screen (tabs, filters, a record of each kind, the
 * New lead / New appointment / estimate forms, the calculator's services, every settings tab), the
 * technician app, and the public estimator with every flow answered to its summary. Each screen's text is
 * kept in `scenario.screens` for the checks.
 */
async function walkCompany(t, scenario) {
  const { page } = t;
  const read = async (screen) => {
    const data = await page.evaluate(readPage);
    scenario.screens.push({ screen: `${scenario.short} · ${screen}`, ...data });
    return data;
  };
  const step = (name, run) => t.step(`${scenario.short} · ${name}`, run);
  const settle = () => page.waitForTimeout(450);
  const main = page.locator("main");
  /** A nav destination, once its own page has replaced the last one (its heading is the nav title). */
  const go = async (name, path) => {
    await t.nav(name);
    await t.path(path, `${name} did not open`);
    await t.until(async () => (await t.text("main h1")).startsWith(name), `${name}'s page did not render`);
    await settle();
  };

  /** Every tab of the page's own tab lists. */
  const readTabs = async (screen, scope = main) => {
    const tabs = scope.locator("[role=tablist] [role=tab]");
    for (let i = 0; i < (await tabs.count()); i += 1) {
      const tab = tabs.nth(i);
      if ((await tab.getAttribute("aria-selected")) === "true" || (await tab.isDisabled())) continue;
      const label = squash(await tab.innerText());
      await tab.click();
      await settle();
      await read(`${screen} › ${label}`);
    }
  };
  /** Every toolbar filter, opened (their options are only in the page while open). */
  const readFilters = async (screen) => {
    const filters = main.locator("[role=combobox][aria-label*=': ']");
    for (let i = 0; i < (await filters.count()); i += 1) {
      const label = (await filters.nth(i).getAttribute("aria-label"))?.split(":")[0] ?? "Filter";
      await filters.nth(i).click();
      await t.visible(page.getByRole("option"), `the ${label} filter has no options`);
      await read(`${screen} › ${label} filter`);
      await closeList(t);
    }
  };
  /** A sheet or dialog: its text and its tabs, then closed. */
  const readDialog = async (screen) => {
    const dialog = page.getByRole("dialog").last();
    await t.visible(dialog, `${screen} did not open`);
    await settle();
    await read(screen);
    await readTabs(screen, dialog);
    await page.keyboard.press("Escape");
    await t.hidden(dialog, `${screen} did not close`);
  };
  /** Each trade tile of an open form, with the services the next select then offers. */
  const readTradesAndServices = async (screen, dialog, serviceSelect) => {
    const radios = dialog.locator("[role=radiogroup][aria-label=Trade] [role=radio]");
    const count = await radios.count();
    for (let i = 0; i < Math.max(count, 1); i += 1) {
      if (count) await radios.nth(i).click();
      const trade = count ? squash(await radios.nth(i).innerText()).split(" ")[0] : "";
      const select = dialog.locator(serviceSelect);
      if ((await select.count()) && (await select.isEnabled())) {
        await select.click();
        await t.visible(page.getByRole("option"), `${screen}: the service list did not open`);
        await read(`${screen} › ${trade || "Service"} services`);
        await closeList(t);
      }
    }
  };

  await step("dashboard", async () => {
    await t.path(/^\/app$/, "the walk did not start on the dashboard");
    await t.visible(page.getByTestId("dashboard-grid"), "the dashboard did not render");
    await settle();
    await read("Dashboard");
  });

  await step("New lead form", async () => {
    await page.getByTestId("dashboard-new-lead").click();
    const sheet = t.dialog("New lead");
    await t.visible(sheet, "the New lead sheet did not open");
    await read("New lead");
    if (scenario.onNewLead) await scenario.onNewLead(sheet);
    await readTradesAndServices("New lead", sheet, "#new-lead-service");
    await closeSheet(t, sheet);
  });

  await step("inbox", async () => {
    await t.nav("Inbox");
    await t.path(/^\/app\/inbox/, "Inbox did not open");
    await t.visible(page.getByTestId("inbox-surface"), "the inbox did not render");
    await settle();
    await read("Inbox");
  });

  await step("pipeline, its filters and a lead", async () => {
    await go("Pipeline", /^\/app\/pipeline$/);
    await t.visible(page.getByTestId("pipeline-board"), "the board did not render");
    await read("Pipeline");
    await readFilters("Pipeline");
    const card = page.locator("[data-testid=lead-card] [aria-roledescription='draggable lead']").first();
    if (await card.count()) {
      await card.click();
      await readDialog("Pipeline › a lead");
    }
  });

  await step("customers and a customer", async () => {
    await go("Customers", /^\/app\/customers$/);
    await read("Customers");
    await readFilters("Customers");
    const row = main.locator("tbody tr").first();
    if (await row.count()) {
      await row.click();
      await t.path(/^\/app\/customers\/cus_/, "the customer did not open");
      await settle();
      await read("Customer");
      await readTabs("Customer");
    }
  });

  await step("estimates and an estimate", async () => {
    await go("Estimates", /^\/app\/estimates$/);
    await read("Estimates");
    await readFilters("Estimates");
    const row = main.locator("tbody tr").first();
    if (await row.count()) {
      await row.click();
      await t.path(/^\/app\/estimates\/est_/, "the estimate did not open");
      await settle();
      await read("Estimate");
    }
  });

  await step("the estimate builder: templates and the price book", async () => {
    await go("Estimates", /^\/app\/estimates$/);
    await page.getByRole("link", { name: "New estimate" }).or(page.getByRole("button", { name: "New estimate" })).first().click();
    await t.path(/^\/app\/estimates\/new/, "New estimate did not open the builder");
    await t.visible(page.locator("#estimate-template"), "the builder did not render");
    await settle();
    const template = page.locator("#estimate-template");
    const radios = template.locator("[role=radio]");
    const count = await radios.count();
    for (let i = 0; i < Math.max(count, 1); i += 1) {
      if (count) await radios.nth(i).click();
      await settle();
      const trade = count ? squash(await radios.nth(i).innerText()).split(" ")[0] : "";
      await read(`New estimate${trade ? ` › ${trade}` : ""} templates`);
      await page.getByRole("button", { name: "Add from price book" }).click();
      const sheet = t.dialog("Add from the price book");
      await t.visible(sheet, "the price book did not open");
      await read(`New estimate${trade ? ` › ${trade}` : ""} price book`);
      await page.keyboard.press("Escape");
      await t.hidden(sheet, "the price book did not close");
    }
  });

  await step("price calculator: every industry and service", async () => {
    await go("Price calculator", /^\/app\/calculator/);
    const industries = main.locator("[role=tablist][aria-label=Industry] [role=tab]");
    const count = await industries.count();
    for (let i = 0; i < Math.max(count, 1); i += 1) {
      if (count) {
        await industries.nth(i).click();
        await settle();
      }
      const industry = count ? squash(await industries.nth(i).innerText()) : "";
      await read(`Price calculator${industry ? ` › ${industry}` : ""}`);
      // The services pane: each service opens its questions and options in the editor.
      const services = main.locator("[data-service-id] button:not([aria-label])").filter({ hasText: /questions?/ });
      const serviceCount = await services.count();
      for (let s = 0; s < serviceCount; s += 1) {
        await services.nth(s).click();
        await settle();
        await read(`Price calculator${industry ? ` › ${industry}` : ""} › service ${s + 1}`);
      }
    }
  });

  await step("schedule: day, week, list and a booking form", async () => {
    await go("Schedule", /^\/app\/schedule/);
    await read("Schedule");
    await readFilters("Schedule");
    for (const view of ["Week", "List"]) {
      await main.getByRole("button", { name: view, exact: true }).click();
      await settle();
      await read(`Schedule › ${view}`);
    }
    await main.getByRole("button", { name: "Day", exact: true }).click();
    await page.getByTestId("schedule-new").click();
    const sheet = t.dialog(/^New /);
    await t.visible(sheet, "the New appointment sheet did not open");
    await read("New appointment");
    await closeSheet(t, sheet);
  });

  await step("jobs and a job", async () => {
    await go("Jobs", /^\/app\/jobs$/);
    await read("Jobs");
    await readFilters("Jobs");
    await readTabs("Jobs");
    const job = main.locator("a[href^='/app/jobs/job_'], tbody tr").first();
    if (await job.count()) {
      await job.click();
      await t.path(/^\/app\/jobs\/job_/, "the job did not open");
      await settle();
      await read("Job");
      await readTabs("Job");
    }
  });

  await step("team and a team member", async () => {
    await go("Team", /^\/app\/team/);
    await read("Team");
    await readTabs("Team");
    await main.locator("[role=tablist] [role=tab]").first().click();
    // Members are cards (links) in the default grid view.
    const member = main.locator("a[href^='/app/team/']").first();
    await (await t.visible(member, "the team grid did not render")).click();
    await t.path(/^\/app\/team\/[^/?]+$/, "the team member did not open");
    await settle();
    await read("Team member");
  });

  await step("finance", async () => {
    await go("Finance", /^\/app\/finance/);
    await read("Finance");
    await readTabs("Finance");
    await readFilters("Finance");
  });

  await step("reports", async () => {
    await go("Reports", /^\/app\/reports/);
    await read("Reports");
    await readTabs("Reports");
  });

  await step("automations", async () => {
    await go("Automations", /^\/app\/automations/);
    await read("Automations");
  });

  await step("every settings tab", async () => {
    await go("Settings", /^\/app\/settings/);
    const nav = page.getByRole("navigation", { name: "Settings" });
    const links = nav.getByRole("link");
    await t.visible(links, "the settings navigation did not render");
    const count = await links.count();
    t.check(count >= 7, `only ${count} settings tabs`);
    for (let i = 0; i < count; i += 1) {
      await links.nth(i).click();
      await t.until(async () => (await links.nth(i).getAttribute("aria-current")) === "page", "the settings tab did not open");
      await settle();
      // The link reads "Price book" then its hint on the next line.
      const name = (await links.nth(i).innerText()).split("\n")[0].trim();
      await read(`Settings › ${name}`);
      // The price book and templates show one industry at a time.
      const industries = main.locator("[data-testid=industry-switch-item]");
      for (let k = 1; k < (await industries.count()); k += 1) {
        await industries.nth(k).click();
        await settle();
        await read(`Settings › ${name} › ${squash(await industries.nth(k).innerText())}`);
      }
    }
  });

  await step("technician app: today, schedule, leads, profile", async () => {
    await t.switchExperience("Technician app");
    await t.path(/^\/field/, "the technician app did not open");
    await settle();
    await read("Field › Today");
    const phone = page.locator("[data-slot=phone-frame]");
    for (const tab of ["Schedule", "Leads", "Profile"]) {
      await phone.getByRole("link", { name: new RegExp(`^${tab}`) }).last().click();
      await settle();
      await read(`Field › ${tab}`);
    }
    await phone.getByRole("link", { name: /^Leads/ }).last().click();
    const lead = phone.locator("a[href^='/field/leads/lead_']").first();
    if (await lead.count()) {
      await lead.click();
      await settle();
      await read("Field › a lead");
    }
    await phone.getByRole("link", { name: /^Schedule/ }).last().click();
    const stop = phone.locator("a[href^='/field/visits/'], a[href^='/field/jobs/']").first();
    if (await stop.count()) {
      await stop.click();
      await settle();
      await read("Field › a stop");
    }
  });

  await step("public estimator: every flow to its summary", async () => {
    await page.getByRole("link", { name: "Customer estimator" }).first().click();
    await t.path(new RegExp(`^/estimate/${scenario.slug}`), "the Customer estimator link did not open the estimator");
    const root = estimatorRoot(page);
    // The first screen's own section: a flow's first question can ask "What can we help with?" too.
    const section = root.locator("section", { has: page.getByRole("heading", { name: "What can we help with?" }) });
    const start = section;
    await t.visible(start, "the estimator did not render");
    await settle();
    await read("Estimator");
    if (scenario.onEstimatorStart) await scenario.onEstimatorStart(root);
    const trades = /\bservices? · from\b/.test(await t.text(section.locator("button").first()))
      ? await section.locator("button").count()
      : 0;
    for (let tradeIndex = 0; tradeIndex < Math.max(trades, 1); tradeIndex += 1) {
      if (trades) {
        await section.locator("button").nth(tradeIndex).click();
        await settle();
        await read(`Estimator › trade ${tradeIndex + 1}`);
      }
      const hero = root.getByRole("button", { name: /^Start my estimate/ });
      const services = (await hero.count()) ? 1 : await section.locator("button").count();
      for (let s = 0; s < services; s += 1) {
        if (await hero.count()) await hero.click();
        else await section.locator("button").nth(s).click();
        await answerQuestions(t, (heading) => read(`Estimator › ${heading}`));
        await read("Estimator › summary");
        // Back through the answers to the service list.
        for (let back = 0; back < 20 && !(await start.isVisible()); back += 1) {
          const backButton = root.getByRole("button", { name: /^Back$/ }).first();
          // The Back that left the first question may still be landing on the list: wait for one or the other.
          await t.until(async () => (await start.isVisible()) || (await backButton.isVisible()), "neither Back nor the services are on screen");
          if (await start.isVisible()) break;
          // A Back caught while its screen is still leaving vanishes under the click: give up on it and look again
          // (the check after the loop still fails the step if Back never reaches the services).
          await backButton.click({ timeout: 3000 }).catch(() => {});
          await page.waitForTimeout(350);
        }
        await t.visible(start, "Back did not return to the services");
      }
      if (trades) {
        await root.getByRole("button", { name: "All services" }).click();
        await settle();
      }
    }
  });
}

async function threeScenarios(t) {
  const { page } = t;
  const modules = await loadModules();
  const scenarios = [
    { short: "Northwind", name: "Northwind Heating & Air", slug: "northwind-heating-air", screens: [] },
    { short: "Luxe", name: "Luxe Bath & Remodel", slug: "luxe-bath-remodel", screens: [] },
    { short: "Summit", name: "Summit Home Services", slug: "summit-home-services", screens: [] },
  ];
  const [northwind, luxe, summit] = scenarios;
  /** What Summit shows side by side, recorded where the walk sees it. */
  const sideBySide = new Map();
  const note = (where, names) => sideBySide.set(where, names);
  summit.onNewLead = async (sheet) =>
    note("New lead trade picker", (await sheet.locator("[role=radiogroup][aria-label=Trade] [role=radio]").allInnerTexts()).map((text) => text.split("\n")[0]));
  summit.onEstimatorStart = async (root) => {
    const section = root.locator("section", { has: page.getByRole("heading", { name: "What can we help with?" }) });
    note("public estimator", (await section.locator("button").allInnerTexts()).map((text) => text.split("\n")[0]));
  };

  /** From the estimator back into the next company's workspace, through the launcher. */
  const openWorkspaceOf = async (scenario) => {
    await page.getByRole("button", { name: /^Prototype$/ }).filter({ visible: true }).first().click();
    await page.getByRole("link", { name: "Back to launcher" }).click();
    await t.path(/^\/$/, "Back to launcher did not open the launcher");
    const card = page.locator("li", { hasText: scenario.name }).filter({ has: page.getByRole("link", { name: /Open workspace/ }) }).first();
    await card.getByRole("link", { name: /Open workspace/ }).click();
    await t.path(/^\/app$/, "the launcher's Open workspace did not open the workspace");
    await t.until(async () => (await t.text("[data-sidebar=sidebar]")).includes(scenario.name), `the workspace is not ${scenario.name}'s`);
  };

  /** Everything the walk read, kept beside the screenshots as the evidence behind the verdicts. */
  const keepTexts = () =>
    writeFile(
      join(t.dir, "texts.json"),
      JSON.stringify(scenarios.map(({ short, screens }) => ({ company: short, screens })), null, 1),
    );

  await walkCompany(t, northwind);
  await keepTexts();

  await t.step("Northwind: HVAC only — no other industry's services, templates, items, flows, filters or badges", async () => {
    const own = modules.find((mod) => mod.id === "hvac");
    const others = modules.filter((mod) => mod.id !== "hvac");
    // Names of other trades' things, except the ones HVAC itself uses (a "Service call" is everyone's).
    const terms = [...new Set(others.flatMap((mod) => mod.names))]
      .filter((name) => name.length >= 4 && !own.corpus.includes(name.toLowerCase()))
      .sort((a, b) => b.length - a.length);
    const pattern = new RegExp(`(?<![\\w-])(${terms.map(escapeRegex).join("|")})(?![\\w-])`, "i");
    const hits = hitsIn(northwind.screens, pattern);
    // Filters and badges name a trade by itself: a label that is another module's name.
    const trade = new RegExp(`^(${others.map((mod) => escapeRegex(mod.name)).join("|")})\\b`);
    for (const { screen, labels } of northwind.screens) {
      for (const label of labels) if (trade.test(label)) hits.push({ screen, word: label.match(trade)[0], sentence: label });
    }
    t.details = describeHits(hits);
    t.check(hits.length === 0, `${hits.length} hit${hits.length === 1 ? "" : "s"} — ${describeHits(hits).slice(0, 3).join(" · ")}`);
  }, { soft: true });

  await openWorkspaceOf(luxe);
  await walkCompany(t, luxe);
  await keepTexts();

  await t.step("Luxe: bathroom only — never kitchen, cabinet, countertop, basement, flooring, hardwood, sunroom, addition or garage", async () => {
    const hits = hitsIn(luxe.screens, LUXE_FORBIDDEN);
    t.details = describeHits(hits);
    t.check(hits.length === 0, `${hits.length} hit${hits.length === 1 ? "" : "s"} — ${describeHits(hits).slice(0, 3).join(" · ")}`);
  }, { soft: true });

  await openWorkspaceOf(summit);
  await walkCompany(t, summit);
  await keepTexts();

  await t.step("Summit: HVAC, plumbing and bathroom renovation side by side", async () => {
    const trio = (names) => ["HVAC", "Plumbing", "Renovation"].every((name) => names.some((label) => label.startsWith(name)));
    const screens = new Map(summit.screens.map((screen) => [screen.screen.replace(/^Summit · /, ""), screen]));
    const labelsOf = (prefix) => [...screens].filter(([name]) => name.startsWith(prefix)).flatMap(([, screen]) => screen.labels);
    const problems = [];
    if (!trio(sideBySide.get("New lead trade picker") ?? [])) problems.push(`New lead trade picker: ${(sideBySide.get("New lead trade picker") ?? []).join(", ")}`);
    if (!/Bathroom remodels only/.test(screens.get("New lead")?.text ?? "")) problems.push("New lead: Renovation does not read Bathroom remodels only");
    for (const filter of ["Pipeline › Industry filter", "Jobs › Industry filter", "Schedule › Trade filter"]) {
      if (!trio(screens.get(filter)?.labels ?? [])) problems.push(`${filter}: ${(screens.get(filter)?.labels ?? []).filter((label) => label.length < 24).join(", ") || "not found"}`);
    }
    if (!trio(labelsOf("Settings › Price book"))) problems.push("Settings › Price book does not switch between the three");
    for (const name of ["HVAC", "Plumbing", "Renovation"]) {
      if (!new RegExp(`\\b${name}\\b`).test(screens.get("Settings › Estimate templates")?.text ?? "")) problems.push(`Settings › Estimate templates has no ${name}`);
    }
    if (!trio(labelsOf("Price calculator"))) problems.push("Price calculator does not show the three industries");
    const estimator = sideBySide.get("public estimator") ?? [];
    if (estimator.length !== 3 || !estimator.some((name) => /bath/i.test(name))) problems.push(`public estimator trades: ${estimator.join(", ")}`);
    t.details = problems;
    t.check(problems.length === 0, problems.slice(0, 3).join(" · "));
  }, { soft: true });
}

/* ── registry ──────────────────────────────────────────────────────────── */

const STORIES = [
  {
    key: "a",
    name: "lead-to-cash",
    title: "Lead to cash",
    walk: "dashboard → New lead → drag to Contacted → site visit → estimate → send → accept → job → tasks → expense → Finance",
    device: "desktop",
    company: "co_summit",
    start: "/app",
    run: leadToCash,
  },
  {
    key: "b",
    name: "customer-to-field",
    title: "Customer → office → field",
    walk: "/estimate full submission → Pipeline › New lead (calculator marker) → site visit → /app/schedule → the technician's /field/schedule",
    device: "desktop",
    company: "co_summit",
    start: "/estimate/summit-home-services",
    run: customerToField,
  },
  {
    key: "c",
    name: "technician-to-office",
    title: "Technician → office",
    walk: "/field on a phone: next stop → On my way → Start → complete the visit → sync log, Automations runs, the lead's next action",
    device: "phone",
    company: "co_summit",
    start: "/app/automations",
    // The technician's morning, before their first site visit (with --at, a later visit on their schedule).
    at: "09:40",
    run: technicianToOffice,
  },
  {
    key: "d",
    name: "admin-to-workspace",
    title: "Admin → workspace",
    walk: "activate Plumbing for Northwind → sidebar Industries, New lead, Settings › Industries & services → deactivate",
    device: "desktop",
    start: "/admin/companies/co_northwind",
    run: adminToWorkspace,
  },
  {
    key: "e",
    name: "service-scope",
    title: "Service scope",
    walk: "narrow Peak's Renovation to bathroom + kitchen → New lead, Settings › Industries & services, /estimate → restore",
    device: "desktop",
    start: "/admin/companies/co_peak",
    run: serviceScope,
  },
  {
    key: "f",
    name: "new-tenant",
    title: "New tenant",
    walk: "New company wizard (bathroom-only remodeler) → its empty dashboard, pipeline, schedule, finance, settings",
    device: "desktop",
    start: "/admin/companies",
    run: newTenant,
  },
  {
    key: "g",
    name: "ghl-states",
    title: "GoHighLevel states",
    walk: "connect Harbor (pill turns green) → Evergreen (suspended): Saved — sync queued → reactivate in the admin → reconnect → send the queue",
    device: "desktop",
    company: "co_harbor",
    start: "/app/settings/integrations",
    run: ghlStates,
  },
  {
    key: "h",
    name: "calculator-builder",
    title: "Calculator builder",
    walk: "change a base price → the live preview and /estimate show it",
    device: "desktop",
    company: "co_summit",
    start: "/app/calculator",
    run: calculatorBuilder,
  },
  {
    key: "i",
    name: "three-scenarios",
    title: "The client's three scenarios",
    walk: "Northwind (HVAC only), Luxe (bathroom only), Summit (HVAC + plumbing + bathroom): every /app screen, /field and /estimate, read literally",
    device: "desktop",
    company: "co_northwind",
    start: "/app",
    run: threeScenarios,
  },
];

/* ── main ──────────────────────────────────────────────────────────────── */

function parseArgs(argv) {
  const flags = new Map();
  const names = [];
  for (const arg of argv) {
    if (arg.startsWith("--")) {
      const [key, value = "true"] = arg.slice(2).split("=");
      flags.set(key, value);
    } else names.push(arg.toLowerCase());
  }
  return { flags, names };
}

function clockAt(value) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) throw new Error(`--at: expected HH:MM, got "${value}"`);
  const at = new Date();
  at.setHours(Number(match[1]), Number(match[2]), 0, 0);
  return at;
}

async function runStory(browser, definition, at) {
  const dir = join(OUT, `${definition.key}-${definition.name}`);
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const context = await browser.newContext({
    ...DEVICES[definition.device],
    colorScheme: "light",
    reducedMotion: "no-preference",
  });
  await context.clock.setFixedTime(at);
  // The dev server's hot-update socket, answered here and never connected: an edit elsewhere in the repo
  // (other people work alongside) would otherwise reload the page mid-story and wipe the in-memory data.
  await context.routeWebSocket((url) => url.port === new URL(BASE).port && url.searchParams.has("token"), () => undefined);
  await context.addInitScript(preparePage, { company: definition.company ?? null });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT);
  const story = new Story(definition, page, dir);
  const started = Date.now();
  let error = "";
  try {
    await page.goto(`${BASE}${definition.start}`, { waitUntil: "networkidle", timeout: 60_000 });
    await definition.run(story);
  } catch (caught) {
    if (!(caught instanceof StoryStopped)) error = firstLine(caught);
  } finally {
    await context.close().catch(() => undefined);
  }
  const failed = story.steps.find((s) => !s.ok);
  return {
    key: definition.key,
    name: definition.name,
    title: definition.title,
    clock: at.toTimeString().slice(0, 5),
    ok: !failed && !error,
    ms: Date.now() - started,
    error: error || failed?.error || "",
    failedStep: failed ? `${failed.n}. ${failed.name}` : error ? "(outside a step)" : "",
    steps: story.steps,
  };
}

function printTable(results, totalMs) {
  const rows = results.map((r) => {
    const passed = r.steps.filter((s) => s.ok).length;
    return [r.key, r.title, `${passed}/${r.steps.length}`, seconds(r.ms), r.ok ? "PASS" : "FAIL"];
  });
  const head = ["", "Story", "Steps", "Time", "Result"];
  const widths = head.map((h, i) => Math.max(h.length, ...rows.map((row) => row[i].length)));
  const line = (cells) => cells.map((cell, i) => (i >= 2 ? cell.padStart(widths[i]) : cell.padEnd(widths[i]))).join("   ");
  console.log(`\n${line(head)}`);
  console.log(widths.map((w) => "─".repeat(w)).join("   "));
  for (const row of rows) console.log(line(row));
  const failed = results.filter((r) => !r.ok);
  console.log(
    `\n${results.length} ${results.length === 1 ? "story" : "stories"} · ${results.length - failed.length} passed · ${failed.length} failed · ${seconds(totalMs)}`,
  );
  for (const r of failed) {
    const steps = r.steps.filter((s) => !s.ok);
    if (steps.length === 0) console.log(`\nFAIL ${r.key}. ${r.title} — ${r.error}`);
    for (const step of steps) {
      console.log(`\nFAIL ${r.key}. ${r.title} — step ${step.n}. ${step.name}`);
      console.log(`  ${step.error}`);
      for (const problem of step.problems.slice(0, 5)) console.log(`  • ${problem}`);
      for (const line of step.details ?? []) console.log(`  - ${line}`);
      if (step.shot) console.log(`  screenshot: ${step.shot}`);
    }
  }
}

async function main() {
  const { flags, names } = parseArgs(process.argv.slice(2));
  if (flags.has("list")) {
    for (const s of STORIES) console.log(`${s.key}  ${s.name.padEnd(22)} ${s.title}\n   ${s.walk}`);
    return 0;
  }
  const chosen = names.length
    ? names.map((name) => {
        const found = STORIES.find((s) => s.key === name || s.name === name);
        if (!found) throw new Error(`Unknown story "${name}" — run with --list to see them.`);
        return found;
      })
    : STORIES;
  // An explicit --at applies to every story; otherwise each runs at its own moment (default 10:30).
  const atFlag = flags.get("at");
  const jobs = Math.max(1, Number(flags.get("jobs") ?? 1));

  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  const started = Date.now();
  const results = new Array(chosen.length);
  try {
    let next = 0;
    const worker = async () => {
      while (next < chosen.length) {
        const index = next;
        next += 1;
        const definition = chosen[index];
        const at = clockAt(atFlag ?? definition.at ?? "10:30");
        console.log(`▶ ${definition.key}. ${definition.title}  (clock ${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")})`);
        const result = await runStory(browser, definition, at);
        results[index] = result;
        console.log(`${result.ok ? "PASS" : "FAIL"} ${definition.key}. ${definition.title} (${seconds(result.ms)})`);
      }
    };
    await Promise.all(Array.from({ length: Math.min(jobs, chosen.length) }, worker));
  } finally {
    await browser.close();
  }
  const totalMs = Date.now() - started;
  printTable(results, totalMs);
  await writeFile(
    join(OUT, "report.json"),
    JSON.stringify({ base: BASE, at: atFlag ?? "per story", ms: totalMs, stories: results }, null, 2),
  );
  return results.every((r) => r.ok) ? 0 : 1;
}

main().then(
  (code) => process.exit(code),
  (error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(2);
  },
);

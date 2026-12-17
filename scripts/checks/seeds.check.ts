/**
 * Seed integrity: the company accounts, plans, permission matrix and platform
 * metrics have to agree with the brief and with each other — and so does the
 * service scope: what each module's categories, price book, templates and
 * calculator flows leave a company that was granted only part of a module.
 *
 *   node scripts/run-ts.mjs scripts/checks/seeds.check.ts
 *
 * Prints the companies and the 12-month series, then throws (exit 1) if any
 * expectation fails.
 */
import { differenceInCalendarDays, differenceInMinutes, format, parseISO, startOfMonth, subMonths } from "date-fns";
import { DEFAULT_COMPANY_ID, GHL_SCOPES, SEED_COMPANIES } from "@/data/companies";
import { DEFAULT_ROLE_PERMISSIONS, PERMISSION_GROUPS, PERMISSION_KEYS } from "@/data/permissions";
import { AUDIT_EVENTS, PLATFORM_METRICS, PLATFORM_STAFF } from "@/data/platform";
import { companyMrr, MODULE_ADDON_PRICE, PLAN_BY_ID, PLANS } from "@/data/plans";
import { compact, money, percent } from "@/lib/format";
import type {
  AuditEvent,
  CalculatorConfig,
  Company,
  CompanyStatus,
  GhlStatus,
  ModuleId,
  PermissionKey,
  PlanId,
  TeamRole,
  WorkspaceData,
} from "@/types";

/* ── Tiny harness ──────────────────────────────────────────────────────── */

const failures: string[] = [];
let checks = 0;

function expect(ok: boolean, message: string): void {
  checks += 1;
  if (!ok) failures.push(message);
}

function expectEqual<T>(actual: T, expected: T, what: string): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  expect(a === e, `${what}: expected ${e}, got ${a}`);
}

function isUnique(values: readonly string[]): boolean {
  return new Set(values).size === values.length;
}

function between(value: number, low: number, high: number): boolean {
  return value >= low && value <= high;
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function sorted<T extends string>(values: readonly T[]): T[] {
  return [...values].sort();
}

function table(rows: string[][]): string {
  const widths = rows[0].map((_, column) => Math.max(...rows.map((row) => row[column].length)));
  const line = (row: string[]) => row.map((cell, column) => cell.padEnd(widths[column])).join("  ");
  return rows.map((row) => `  ${line(row).trimEnd()}`).join("\n");
}

const now = new Date();
const PLAN_IDS = Object.keys(PLAN_BY_ID) as PlanId[];
const MODULE_IDS = Object.keys(MODULE_ADDON_PRICE) as ModuleId[];

/* ── Plans ─────────────────────────────────────────────────────────────── */

function checkPlans(): void {
  /** id → [name, monthly, yearly, seats, modules included], from the brief. */
  const brief: Record<PlanId, [string, number, number, number, number]> = {
    starter: ["Starter", 149, 1490, 5, 1],
    growth: ["Growth", 349, 3490, 15, 2],
    scale: ["Scale", 749, 7490, 40, 4],
    enterprise: ["Enterprise", 1499, 14990, 150, 6],
  };

  expectEqual(PLANS.map((p) => p.id), ["starter", "growth", "scale", "enterprise"], "plan order");
  for (const plan of PLANS) {
    const { id, features } = plan;
    expect(PLAN_BY_ID[id] === plan, `PLAN_BY_ID.${id} is the same plan as in PLANS`);
    expectEqual(
      [plan.name, plan.priceMonthly, plan.priceYearly, plan.seatsIncluded, plan.modulesIncluded],
      brief[id],
      `${id} pricing`,
    );
    expect(plan.description.length > 0 && !plan.description.includes("\n"), `${id} has a one-line description`);
    expect(between(features.length, 6, 8) && isUnique(features), `${id} has 6–8 distinct features`);
    expect(Boolean(plan.highlighted) === (id === "growth"), `${id}: only Growth is highlighted`);
  }

  expectEqual(
    MODULE_ADDON_PRICE,
    {
      hvac: 99,
      plumbing: 89,
      roofing: 99,
      renovation: 129,
      electrical: 89,
      landscaping: 69,
      pest_control: 59,
      cleaning: 59,
      garage_door: 59,
      painting: 69,
    },
    "module add-on prices",
  );

  const mrr = companyMrr;
  expectEqual(mrr("starter", []), 149, "companyMrr: plan only");
  expectEqual(mrr("growth", ["hvac"]), 349, "companyMrr: within the included count");
  expectEqual(mrr("growth", ["hvac", "plumbing", "electrical"]), 349 + 89, "companyMrr: one add-on");
  expectEqual(mrr("starter", ["plumbing", "renovation", "hvac"]), 149 + 99 + 89, "companyMrr: the priciest module is included");
  expectEqual(mrr("starter", ["hvac", "renovation", "plumbing"]), 149 + 99 + 89, "companyMrr: module order is irrelevant");
  expectEqual(mrr("growth", ["hvac", "hvac", "hvac"]), 349, "companyMrr: duplicates are ignored");
  expectEqual(mrr("enterprise", MODULE_IDS), 1499 + 69 + 59 + 59 + 59, "companyMrr: every module on Enterprise");
}

/* ── Companies ─────────────────────────────────────────────────────────── */

/** [id, name, city, state, plan, status, seats used, modules] — from the brief, in order. */
const COMPANY_BRIEF: [string, string, string, string, PlanId, CompanyStatus, number, ModuleId[]][] = [
  ["co_summit", "Summit Home Services", "Austin", "TX", "scale", "active", 22, ["hvac", "plumbing", "renovation"]],
  ["co_northwind", "Northwind Heating & Air", "Denver", "CO", "growth", "active", 11, ["hvac"]],
  ["co_luxe", "Luxe Bath & Remodel", "Scottsdale", "AZ", "growth", "active", 9, ["renovation"]],
  ["co_ironclad", "Ironclad Roofing Co.", "Tampa", "FL", "starter", "active", 5, ["roofing"]],
  ["co_brightwire", "BrightWire Electric", "Charlotte", "NC", "growth", "trial", 6, ["electrical"]],
  ["co_clearwater", "Clearwater Plumbing & Drain", "Portland", "OR", "starter", "past_due", 5, ["plumbing"]],
  ["co_peak", "Peak Roofing & Exteriors", "Nashville", "TN", "scale", "active", 18, ["roofing", "renovation"]],
  ["co_harbor", "Harbor Home Pros", "San Diego", "CA", "growth", "onboarding", 4, ["hvac", "plumbing", "electrical"]],
  ["co_evergreen", "Evergreen Comfort Systems", "Minneapolis", "MN", "growth", "suspended", 7, ["hvac", "electrical"]],
];

/** Account health the admin console should show for each status: [min, max]. */
const HEALTH_RANGE: Record<CompanyStatus, [number, number]> = {
  active: [78, 96],
  trial: [65, 75],
  onboarding: [50, 60],
  past_due: [33, 43],
  suspended: [7, 17],
};

/** The connections that are not healthy; every other company is "connected". */
const GHL_BRIEF: Record<string, GhlStatus> = {
  co_clearwater: "degraded",
  co_harbor: "pending",
  co_evergreen: "disconnected",
};

function kebab(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function isTimezone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

function checkGhl(c: Company, created: Date): void {
  const at = (message: string) => `${c.id} GHL: ${message}`;
  const { ghl } = c;
  const synced = [ghl.contactsSynced, ghl.opportunitiesSynced, ghl.appointmentsSynced];

  expectEqual(ghl.status, GHL_BRIEF[c.id] ?? "connected", at("status"));
  expect(/^[A-Za-z0-9]{20}$/.test(ghl.locationId), at(`locationId "${ghl.locationId}" is a 20-char id`));
  expect([ghl.locationName, ghl.pipelineName, ghl.calendarName].every(Boolean), at("location, pipeline and calendar are named"));
  expect(ghl.scopes.every((s) => GHL_SCOPES.includes(s)) && isUnique(ghl.scopes), at("scopes are known and unique"));

  if (ghl.status === "pending") {
    expect(ghl.connectedAt === undefined && ghl.lastSyncAt === undefined, at("never connected: no connectedAt / lastSyncAt"));
    expectEqual([...synced, ghl.errors24h, ghl.avgLatencyMs], [0, 0, 0, 0, 0], at("never connected: zero counts"));
    expectEqual([ghl.tokenLast4, ghl.scopes.length, ghl.webhooks], ["", 0, "not_configured"], at("never connected: no token"));
    return;
  }

  const connectedAt = ghl.connectedAt ? parseISO(ghl.connectedAt).getTime() : Number.NaN;
  const lastSyncAt = ghl.lastSyncAt ? parseISO(ghl.lastSyncAt).getTime() : Number.NaN;
  const minutesSinceSync = differenceInMinutes(now, lastSyncAt);
  expect(/^[0-9a-f]{4}$/.test(ghl.tokenLast4), at(`tokenLast4 "${ghl.tokenLast4}" is four hex chars`));
  expect(ghl.scopes.length >= 6, at("has a realistic set of scopes"));
  expect(synced.every((n) => n > 0) && ghl.contactsSynced > ghl.opportunitiesSynced, at("has synced records"));
  expect(connectedAt >= created.getTime(), at("connected after the account was created"));
  expect(lastSyncAt >= connectedAt && lastSyncAt <= now.getTime(), at("last sync is between connecting and now"));

  if (ghl.status === "connected") {
    expect(minutesSinceSync <= 10, at(`healthy: synced in the last few minutes (${minutesSinceSync}m ago)`));
    expect(between(ghl.errors24h, 0, 2), at(`healthy: 0–2 errors in 24h (${ghl.errors24h})`));
    expect(between(ghl.avgLatencyMs, 180, 420), at(`healthy: latency 180–420 ms (${ghl.avgLatencyMs})`));
    expectEqual(ghl.webhooks, "healthy", at("healthy: webhooks"));
  } else if (ghl.status === "degraded") {
    expect(between(ghl.errors24h, 10, 20), at(`degraded: about 14 errors in 24h (${ghl.errors24h})`));
    expectEqual(ghl.webhooks, "failing", at("degraded: webhooks"));
  } else {
    const daysSinceSync = Math.round(minutesSinceSync / (60 * 24));
    expect(between(daysSinceSync, 11, 13), at(`disconnected: last sync about 12 days ago (${daysSinceSync})`));
  }
}

function checkCompany(c: Company): void {
  const at = (message: string) => `${c.id}: ${message}`;
  const created = parseISO(c.createdAt);

  expect(/^co_[a-z]+$/.test(c.id), at(`id is co_<name>`));
  expectEqual(c.slug, kebab(c.name), at("slug is the kebab-case name"));
  expect(/^[A-Z]{2}$/.test(c.initials), at(`initials "${c.initials}" are two letters`));
  expect(between(c.tagline.length, 1, 60), at("has a short tagline"));

  const color = /^oklch\((0\.\d+) (0\.\d+) (\d+)\)$/.exec(c.brandColor);
  expect(color !== null, at(`brandColor "${c.brandColor}" is an oklch() string`));
  if (color) {
    // Mid lightness reads on white and on near-black; moderate chroma keeps it tasteful.
    expect(between(Number(color[1]), 0.48, 0.68), at(`brandColor lightness ${color[1]} is mid-range`));
    expect(between(Number(color[2]), 0.08, 0.2), at(`brandColor chroma ${color[2]} is moderate`));
  }

  const domain = c.email.split("@")[1];
  expect(/^\(\d{3}\) 555-01\d{2}$/.test(c.phone), at(`phone "${c.phone}" is a fictional 555-01xx number`));
  expect(c.website.startsWith("https://"), at("website is a full https URL"));
  expectEqual(new URL(c.website).hostname, domain, at("website and email share a domain"));
  expectEqual(c.ownerEmail.split("@")[1], domain, at("owner email is on the company domain"));
  expect(isTimezone(c.timezone), at(`timezone "${c.timezone}" is a valid IANA zone`));
  expect(c.ownerName.trim().split(/\s+/).length >= 2, at("owner has a first and last name"));

  expect(PLAN_IDS.includes(c.plan), at(`plan "${c.plan}" exists`));
  expect(c.modules.length > 0 && c.modules.every((m) => MODULE_IDS.includes(m)), at("modules are valid ids"));
  expect(isUnique(c.modules), at("modules are unique"));
  expectEqual(c.seatLimit, PLAN_BY_ID[c.plan].seatsIncluded, at("seatLimit comes from the plan"));
  expect(between(c.seatsUsed, 1, c.seatLimit), at(`seatsUsed ${c.seatsUsed} ≤ seatLimit ${c.seatLimit}`));
  expectEqual(c.mrr, c.status === "suspended" ? 0 : companyMrr(c.plan, c.modules), at("mrr follows plan + modules"));

  const [minHealth, maxHealth] = HEALTH_RANGE[c.status];
  expect(between(c.health, minHealth, maxHealth), at(`health ${c.health} fits ${c.status} (${minHealth}–${maxHealth})`));

  expect(created.getTime() < now.getTime(), at("createdAt is in the past"));
  expect(differenceInCalendarDays(now, created) <= 21 * 31, at("createdAt is within the last ~20 months"));
  expect((c.status === "trial") === (c.trialEndsAt !== undefined), at("only a trial has trialEndsAt"));
  if (c.trialEndsAt) {
    const daysLeft = differenceInCalendarDays(parseISO(c.trialEndsAt), now);
    expect(between(daysLeft, 8, 10), at(`trial ends in about 9 days (${daysLeft})`));
  }

  checkGhl(c, created);
}

function checkCompanies(): void {
  const unique = (pick: (c: Company) => string) => isUnique(SEED_COMPANIES.map(pick));
  expectEqual(SEED_COMPANIES.length, 9, "company count");
  expect(unique((c) => c.id), "company ids are unique");
  expect(unique((c) => c.slug), "company slugs are unique");
  expect(unique((c) => c.initials), "company initials are unique");
  expect(unique((c) => c.brandColor), "brand colours are distinct");
  expect(unique((c) => c.ghl.locationId), "GHL location ids are unique");
  expectEqual(DEFAULT_COMPANY_ID, "co_summit", "DEFAULT_COMPANY_ID");
  expect(SEED_COMPANIES.some((c) => c.id === DEFAULT_COMPANY_ID), "DEFAULT_COMPANY_ID exists in SEED_COMPANIES");

  expectEqual(
    SEED_COMPANIES.map((c) => [c.id, c.name, c.city, c.state, c.plan, c.status, c.seatsUsed, c.modules]),
    COMPANY_BRIEF,
    "companies match the brief (id, name, city, state, plan, status, seats, modules)",
  );

  const statuses: CompanyStatus[] = ["active", "trial", "onboarding", "past_due", "suspended"];
  const ghlStatuses: GhlStatus[] = ["connected", "degraded", "disconnected", "pending"];
  for (const s of statuses) expect(SEED_COMPANIES.some((c) => c.status === s), `a company is ${s}`);
  for (const s of ghlStatuses) expect(SEED_COMPANIES.some((c) => c.ghl.status === s), `a GHL connection is ${s}`);

  const ages = SEED_COMPANIES.map((c) => differenceInCalendarDays(now, parseISO(c.createdAt)));
  expect(Math.max(...ages) >= 18 * 30, "the oldest account is 18+ months old");
  expect(Math.min(...ages) <= 7, "the newest account joined this week");

  SEED_COMPANIES.forEach(checkCompany);
}

/* ── Permissions ───────────────────────────────────────────────────────── */

function checkPermissions(): void {
  expectEqual(
    PERMISSION_GROUPS.map((g) => g.label),
    ["Leads", "Estimates", "Jobs", "Schedule", "Finance", "Team", "Reports & settings"],
    "permission groups",
  );
  expect(isUnique(PERMISSION_GROUPS.map((g) => g.id)), "permission group ids are unique");

  // PERMISSION_KEYS comes from a Record<PermissionKey, …>, so the compiler keeps it exhaustive.
  expectEqual(PERMISSION_KEYS.length, 18, "PermissionKey count");
  const grouped = PERMISSION_GROUPS.flatMap((g) => g.permissions);
  for (const key of PERMISSION_KEYS) {
    const count = grouped.filter((p) => p.key === key).length;
    expect(count === 1, `"${key}" appears exactly once in PERMISSION_GROUPS (found ${count})`);
  }
  expectEqual(grouped.length, PERMISSION_KEYS.length, "PERMISSION_GROUPS has no extra permissions");
  expect(grouped.every((p) => p.label && p.description), "every permission has a label and a description");
  expect(isUnique(grouped.map((p) => p.label)), "permission labels are unique");

  const roles: TeamRole[] = ["owner", "admin", "dispatcher", "sales", "technician"];
  const defaults = DEFAULT_ROLE_PERMISSIONS;
  expectEqual(sorted(Object.keys(defaults)), sorted(roles), "roles in DEFAULT_ROLE_PERMISSIONS");
  for (const role of roles) {
    expect(isUnique(defaults[role]), `${role}: no duplicate permissions`);
    expect(defaults[role].every((key) => PERMISSION_KEYS.includes(key)), `${role}: only known permissions`);
  }

  const technician: PermissionKey[] = ["jobs.view", "jobs.update", "schedule.view", "leads.view"];
  const allButIntegrations = PERMISSION_KEYS.filter((key) => key !== "integrations.manage");
  expectEqual(sorted(defaults.owner), sorted(PERMISSION_KEYS), "owner has every permission");
  expectEqual(sorted(defaults.admin), sorted(allButIntegrations), "admin has everything except integrations.manage");
  expectEqual(sorted(defaults.technician), sorted(technician), "technician permissions");

  const can = (role: TeamRole, ...keys: PermissionKey[]) => keys.every((key) => defaults[role].includes(key));
  const cannot = (role: TeamRole, ...keys: PermissionKey[]) => keys.every((key) => !defaults[role].includes(key));
  expect(can("dispatcher", "schedule.manage", "jobs.assign", "leads.view"), "dispatcher runs schedule + jobs, sees leads");
  expect(cannot("dispatcher", "leads.edit", "finance.view", "settings.manage"), "dispatcher is limited to the board");
  expect(can("sales", "leads.edit", "estimates.create", "schedule.view"), "sales works leads + estimates, sees schedule");
  expect(cannot("sales", "schedule.manage", "estimates.approve", "finance.view"), "sales cannot schedule or approve");
}

/* ── Platform metrics ──────────────────────────────────────────────────── */

function checkPlatformMetrics(): void {
  const months = Array.from({ length: 12 }, (_, i) => subMonths(startOfMonth(now), 11 - i));
  const expectedMonths = months.map((d) => format(d, "yyyy-MM"));
  expectEqual(PLATFORM_METRICS.map((m) => m.month), expectedMonths, "12 consecutive months, oldest first, ending now");
  expectEqual(PLATFORM_METRICS.map((m) => m.label), months.map((d) => format(d, "MMM")), "month labels");

  const first = PLATFORM_METRICS[0];
  const last = PLATFORM_METRICS[PLATFORM_METRICS.length - 1];
  const seatsInUse = sum(SEED_COMPANIES.filter((c) => c.status !== "suspended").map((c) => c.seatsUsed));
  expectEqual(last.companies, SEED_COMPANIES.length, "last month's company count matches SEED_COMPANIES");
  expectEqual(last.mrr, sum(SEED_COMPANIES.map((c) => c.mrr)), "last month's MRR matches the companies' MRR");
  expectEqual(last.activeUsers, seatsInUse, "last month's active users match seats in use on operating accounts");
  expect(last.mrr > first.mrr && last.companies > first.companies, "MRR and company count grew over the year");
  expect(last.syncCalls > first.syncCalls, "sync volume grew with the company count");
  expect(PLATFORM_METRICS.some((m) => m.churned > 0), "the series includes some churn");

  PLATFORM_METRICS.forEach((m, i) => {
    const counts = [m.mrr, m.companies, m.newCompanies, m.churned, m.activeUsers, m.syncCalls];
    expect(counts.every((n) => Number.isInteger(n) && n >= 0), `${m.month}: counts are non-negative integers`);
    expect([m.mrr, m.companies, m.activeUsers, m.syncCalls].every((n) => n > 0), `${m.month}: the platform had customers`);
    expect(between(m.syncErrorRate, 0.003, 0.012), `${m.month}: sync error rate ${m.syncErrorRate} is 0.3%–1.2%`);
    if (i > 0) {
      const moved = m.companies - PLATFORM_METRICS[i - 1].companies;
      expectEqual(moved, m.newCompanies - m.churned, `${m.month}: companies moved by new − churned`);
    }
  });
}

/* ── Audit log ─────────────────────────────────────────────────────────── */

const AUDIT_KINDS: AuditEvent["kind"][] = ["company", "module", "billing", "integration", "user", "security"];

function checkAuditEvents(): void {
  const companies = new Map(SEED_COMPANIES.map((c) => [c.id, c]));
  const actors = new Set(["System", ...PLATFORM_STAFF.map((s) => s.name)]);

  expect(between(AUDIT_EVENTS.length, 40, 50), `about 45 audit events (${AUDIT_EVENTS.length})`);
  expect(isUnique(AUDIT_EVENTS.map((e) => e.id)), "audit event ids are unique");
  expect(between(PLATFORM_STAFF.length, 3, 4), "3–4 platform staff");
  for (const kind of AUDIT_KINDS) expect(AUDIT_EVENTS.some((e) => e.kind === kind), `audit log covers "${kind}"`);

  AUDIT_EVENTS.forEach((event, i) => {
    const at = parseISO(event.at).getTime();
    const label = `${event.id} (${event.action})`;
    const company = event.companyId === undefined ? undefined : companies.get(event.companyId);
    if (i > 0) expect(parseISO(AUDIT_EVENTS[i - 1].at).getTime() >= at, `${label}: sorted newest first`);
    expect(at <= now.getTime(), `${label}: not in the future`);
    expect(differenceInCalendarDays(now, at) <= 30, `${label}: within the last 30 days`);
    expect(AUDIT_KINDS.includes(event.kind), `${label}: known kind`);
    expect(actors.has(event.actor), `${label}: actor "${event.actor}" is platform staff or System`);
    expect(event.action.length > 0 && event.target.length > 0, `${label}: has an action and a target`);
    expect(event.companyId === undefined || company !== undefined, `${label}: companyId "${event.companyId}" exists`);
    if (company) expect(event.target.startsWith(`${company.name} · `), `${label}: target leads with the company name`);
    if (event.kind === "module" || event.kind === "billing") expect(company !== undefined, `${label}: is tied to a company`);
  });

  // The log has to tell the same story as the company list.
  const logged = (c: Company, action: string) => AUDIT_EVENTS.some((e) => e.companyId === c.id && e.action === action);
  for (const c of SEED_COMPANIES) {
    const isNew = differenceInCalendarDays(now, parseISO(c.createdAt)) <= 30;
    if (isNew) expect(logged(c, "Company created"), `${c.id}: its creation is in the audit log`);
    if (c.status === "suspended") expect(logged(c, "Company suspended"), `${c.id}: its suspension is in the audit log`);
    if (c.status === "past_due") expect(logged(c, "Marked past due"), `${c.id}: going past due is in the audit log`);
    if (c.ghl.status === "degraded") expect(logged(c, "Connection degraded"), `${c.id}: the degraded sync is in the audit log`);
  }
  for (const action of ["Plan changed", "Module activated", "Module deactivated", "Invoice paid", "Token rotated"]) {
    expect(AUDIT_EVENTS.some((e) => e.action === action), `audit log has a "${action}" entry`);
  }

  // A billing suspension pauses GoHighLevel — sync, workflows, everything customer-facing — while the team keeps working
  // in the app and its changes queue until reinstatement (Evergreen's "disconnected, changes queued" story depends on it).
  // So the log says sync and automations were paused, and nothing in it says the company's staff were locked out.
  const lockedOut = /\b(user|staff|team|sign-?in|log-?in)s?\b.*\b(access )?(paused|blocked|locked|disabled|revoked|suspended)\b|access (paused|blocked|revoked)/i;
  for (const c of SEED_COMPANIES.filter((s) => s.status === "suspended")) {
    const story = AUDIT_EVENTS.filter((e) => e.companyId === c.id);
    expect(story.some((e) => /sync and automations paused/i.test(e.action)), `${c.id}: its suspension paused GoHighLevel sync and automations`);
    for (const e of story) {
      expect(!lockedOut.test(`${e.action} · ${e.target}`), `${e.id}: "${e.action} · ${e.target}" says the suspended team was locked out`);
    }
  }
}

/* ── Module catalog cross-check ────────────────────────────────────────── */

/**
 * The platform seeds deliberately don't import the module catalog (plans.ts
 * keeps its own add-on price table, the audit log names modules in plain
 * text), so make sure the two haven't drifted. A catalog price of 0 means the
 * module file is still a placeholder.
 */
async function checkModuleCatalog(): Promise<string> {
  let catalog: typeof import("@/data/modules");
  try {
    catalog = await import("@/data/modules");
  } catch (error) {
    return `module catalog could not be loaded — cross-check skipped (${String(error)})`;
  }

  const priced = catalog.MODULES.filter((m) => m.monthlyPrice > 0);
  for (const m of priced) {
    expectEqual(m.monthlyPrice, MODULE_ADDON_PRICE[m.id], `module catalog price for ${m.id} matches MODULE_ADDON_PRICE`);
  }

  const live = new Set(catalog.LIVE_MODULES.map((m) => m.id));
  for (const c of SEED_COMPANIES) {
    expect(c.modules.every((id) => live.has(id)), `${c.id}: only live modules are activated`);
  }

  // Replay the audit log's module entries, oldest first: where it ends up has to match each company's modules.
  const idByName = new Map(catalog.MODULES.map((m) => [m.name, m.id]));
  const replayed = new Map<string, { company: Company; moduleId: ModuleId; active: boolean }>();
  for (const event of AUDIT_EVENTS.filter((e) => e.kind === "module").reverse()) {
    const company = SEED_COMPANIES.find((c) => c.id === event.companyId);
    const moduleId = idByName.get(event.target.split(" · ").at(-1) ?? "");
    expect(company !== undefined && moduleId !== undefined, `${event.id}: "${event.target}" names a catalog module`);
    if (company && moduleId) {
      replayed.set(`${company.id}/${moduleId}`, { company, moduleId, active: event.action === "Module activated" });
    }
  }
  for (const [key, { company, moduleId, active }] of replayed) {
    expectEqual(company.modules.includes(moduleId), active, `${key}: audit log agrees with the company's modules`);
  }

  // Every quote is sized to its job: a template's or a takeoff's scope never states a size the estimate's lines
  // would contradict ("160 feet … five downspouts" on a 114-foot, four-downspout estimate), and a takeoff's scope says
  // what the job is rather than repeating its category's sales line.
  const statedSize = /(?<!every )\b(\d[\d,]*|two|three|four|five|six|seven|eight|nine|ten|twelve)\s+(feet|foot|linear feet|square feet|sq ft|squares|downspouts|grab bars|lights|slim led|sheets)\b/i;
  for (const t of catalog.LIVE_MODULES.flatMap((m) => m.estimateTemplates)) {
    expect(!statedSize.test(t.scope), `${t.id}: the scope states no size the estimator resizes ("${statedSize.exec(t.scope)?.[0]}")`);
  }
  const [{ takeoffFor }, { plainTitle }] = await Promise.all([import("@/data/gen/takeoffs"), import("@/data/gen/catalog")]);
  let takeoffs = 0;
  for (const m of catalog.LIVE_MODULES) {
    for (const category of m.serviceCategories) {
      for (const type of category.jobTypes) {
        const takeoff = takeoffFor(m.id, plainTitle(type.name));
        if (!takeoff) continue;
        takeoffs += 1;
        expect(takeoff.scope.length > 40 && !statedSize.test(takeoff.scope) && !takeoff.scope.includes(category.description), `${m.id}: the takeoff for "${type.name}" describes the work`);
      }
    }
  }

  const pending = catalog.MODULES.length - priced.length;
  return `module catalog: ${priced.length} priced modules match MODULE_ADDON_PRICE, ${pending} still placeholders · ${takeoffs} takeoff scopes read`;
}

/* ── Service scope ─────────────────────────────────────────────────────── */

/**
 * The brief's narrowed companies: a bathroom-only remodeler, and a company
 * that adds bathroom remodels to HVAC and plumbing. Every company not listed
 * has each of its modules in full.
 */
const SCOPE_BRIEF: Record<string, Partial<Record<ModuleId, string[]>>> = {
  co_luxe: { renovation: ["renovation-bathroom"] },
  co_summit: { renovation: ["renovation-bathroom"] },
};

/**
 * Price-book items without a category. Every company with the module gets
 * them however narrowly it was scoped, so a new item is tagged with the
 * categories that use it — or listed here on purpose.
 */
const GENERAL_ITEMS: Partial<Record<ModuleId, string[]>> = {
  hvac: [
    "hvac-pb-install-crew",
    "hvac-pb-service-tech",
    "hvac-pb-permit",
    "hvac-pb-disposal",
    "hvac-pb-filter-merv-11",
    "hvac-pb-smart-thermostat",
  ],
  plumbing: [
    "plumbing-pb-plumber",
    "plumbing-pb-crew",
    "plumbing-pb-service-call",
    "plumbing-pb-permit",
    "plumbing-pb-haul-away",
    "plumbing-pb-protection-plan",
  ],
  roofing: ["roofing-pb-crew", "roofing-pb-repair-tech", "roofing-pb-permit"],
  renovation: [
    "renovation-pb-remodeling-crew",
    "renovation-pb-lead-carpenter",
    "renovation-pb-permit",
    "renovation-pb-dumpster",
    "renovation-pb-baseboard",
  ],
  electrical: ["electrical-pb-electrician", "electrical-pb-crew", "electrical-pb-troubleshooting", "electrical-pb-permit"],
};

/** The fewest price-book items a company narrowed to any one category may be left with. */
const MIN_SCOPED_ITEMS = 8;

/** What the brief's bathroom-only remodeler must still be able to sell. */
const BATHROOM_ONLY = { categoryId: "renovation-bathroom", flows: 2, templates: 3 };

type CatalogSource = Pick<WorkspaceData, "priceBook" | "estimateTemplates" | "calculators" | "settings">;
type Scope = Pick<Company, "modules" | "serviceScope">;

/** A company with one module, granted only the given categories of it. */
function narrowedTo(moduleId: ModuleId, categoryIds: string[]): Scope {
  return { modules: [moduleId], serviceScope: { [moduleId]: categoryIds } };
}

/**
 * The scope rules (src/lib/catalog.ts) applied to the module defaults, the
 * copies a company gets when a module is activated: every tag names a category
 * of its own module, each category on its own still leaves a usable price book
 * with only its own templates and flows, and the seeded companies are scoped
 * as the brief says. Returns the report.
 */
async function checkServiceScope(): Promise<string> {
  let modules: typeof import("@/data/modules");
  let rules: typeof import("@/lib/catalog");
  try {
    [modules, rules] = await Promise.all([import("@/data/modules"), import("@/lib/catalog")]);
  } catch (error) {
    return `service scope could not be checked — the module catalog did not load (${String(error)})`;
  }
  const { LIVE_MODULES } = modules;
  const { catalogFor, describeScope } = rules;

  const calculators: Partial<Record<ModuleId, CalculatorConfig>> = {};
  for (const mod of LIVE_MODULES) if (mod.calculator) calculators[mod.id] = mod.calculator;
  const defaults: CatalogSource = {
    priceBook: LIVE_MODULES.flatMap((mod) => mod.priceBook),
    estimateTemplates: LIVE_MODULES.flatMap((mod) => mod.estimateTemplates),
    calculators,
    // Only the switched-off categories matter to the catalog, and a new company has switched off none.
    settings: {
      taxRate: 0,
      estimateValidDays: 30,
      estimatePrefix: "EST",
      jobPrefix: "JOB",
      businessHours: { start: 7, end: 18 },
      disabledServiceCategoryIds: [],
      rolePermissions: DEFAULT_ROLE_PERMISSIONS,
    },
  };
  const ids = (items: readonly { id: string }[]): string[] => sorted(items.map((item) => item.id));
  const report: string[] = [];

  for (const mod of LIVE_MODULES) {
    const at = (message: string) => `${mod.id} scope: ${message}`;
    const known = new Set(mod.serviceCategories.map((category) => category.id));
    expect(known.size === mod.serviceCategories.length, at("service category ids are unique"));
    expect(isUnique(mod.priceBook.map((item) => item.name)), at("price-book names are unique (template rows name their item)"));

    // Items: the 35–55% margin the module files promise (a swapped price and cost lands far outside), tags that
    // name real categories of this module, and only the general items left untagged.
    for (const item of mod.priceBook) {
      const margin = 1 - item.unitCost / item.unitPrice;
      expect(item.unitPrice > 0 && between(margin, 0.35, 0.55), at(`item ${item.id}: margin ${percent(margin, 1)} is 35–55%`));
      const tags = item.categoryIds;
      if (tags === undefined) continue;
      expect(
        tags.length > 0 && isUnique(tags) && tags.every((id) => known.has(id)),
        at(`item ${item.id}: categoryIds ${JSON.stringify(tags)} are distinct ${mod.name} categories`),
      );
    }
    expectEqual(
      ids(mod.priceBook.filter((item) => item.categoryIds === undefined)),
      sorted(GENERAL_ITEMS[mod.id] ?? []),
      at("items without a category, which every scope gets (GENERAL_ITEMS)"),
    );

    // Templates: each quotes one category of this module, row by row from the price book.
    const book = new Map(mod.priceBook.map((item) => [item.name, item]));
    for (const template of mod.estimateTemplates) {
      const { categoryId } = template;
      expect(
        template.moduleId === mod.id && categoryId !== undefined && known.has(categoryId),
        at(`template ${template.id}: categoryId "${categoryId ?? ""}" is a ${mod.name} category`),
      );
      for (const row of template.lineItems) {
        const source = book.get(row.name);
        expect(
          source !== undefined &&
            source.kind === row.kind &&
            source.unit === row.unit &&
            source.unitPrice === row.unitPrice &&
            source.unitCost === row.unitCost,
          at(`template ${template.id}: "${row.name}" is priced from the price book`),
        );
      }
    }

    // Each category on its own: what a company granted only that category gets.
    const reached = new Set<string>();
    const alone: string[] = [];
    for (const category of mod.serviceCategories) {
      const only = (message: string) => at(`${category.id} alone: ${message}`);
      const entry = catalogFor(narrowedTo(mod.id, [category.id]), defaults).byModule[mod.id];
      if (!entry) {
        expect(false, only("the module is missing from the catalog"));
        continue;
      }
      const flows = entry.calculator?.services ?? [];
      const names = new Set(entry.priceBook.map((item) => item.name));
      for (const item of entry.priceBook) reached.add(item.id);
      alone.push(`${category.id.slice(mod.id.length + 1)} ${entry.priceBook.length}/${entry.templates.length}/${flows.length}`);

      expect(entry.scoped && ids(entry.categories).join() === category.id, only("sells this category only"));
      expect(
        entry.priceBook.length >= MIN_SCOPED_ITEMS,
        only(`at least ${MIN_SCOPED_ITEMS} price-book items (${entry.priceBook.length})`),
      );
      expect(
        entry.priceBook.every((item) => item.categoryIds === undefined || item.categoryIds.includes(category.id)),
        only("no price-book item is only for other categories"),
      );
      expectEqual(
        ids(entry.templates),
        ids(mod.estimateTemplates.filter((template) => template.categoryId === category.id)),
        only("exactly the category's estimate templates"),
      );
      expectEqual(
        ids(flows),
        ids((mod.calculator?.services ?? []).filter((service) => service.categoryId === category.id)),
        only("exactly the category's calculator flows"),
      );
      for (const template of entry.templates) {
        const outside = template.lineItems.filter((row) => !names.has(row.name)).map((row) => row.name);
        expectEqual(outside, [], only(`template ${template.id} rows outside the narrowed price book`));
      }
    }
    for (const item of mod.priceBook) expect(reached.has(item.id), at(`item ${item.id} is in scope for at least one category`));
    report.push(`  ${mod.id} alone (items/templates/flows): ${alone.join(" · ")}`);
  }

  // The brief's bathroom-only remodeler: enough of Renovation left to quote and sell bathrooms.
  const bathroom = catalogFor(narrowedTo("renovation", [BATHROOM_ONLY.categoryId]), defaults).byModule.renovation;
  const bathroomFlows = bathroom?.calculator?.services.length ?? 0;
  const bathroomTemplates = bathroom?.templates.length ?? 0;
  expect(
    bathroomFlows >= BATHROOM_ONLY.flows,
    `bathroom only: at least ${BATHROOM_ONLY.flows} calculator flows (${bathroomFlows})`,
  );
  expect(
    bathroomTemplates >= BATHROOM_ONLY.templates,
    `bathroom only: at least ${BATHROOM_ONLY.templates} estimate templates (${bathroomTemplates})`,
  );

  // The seeded companies: scoped as the brief says, each module whole or narrowed to exactly its grant.
  const rows: string[][] = [["company", "module", "sells", "items", "templates", "flows"]];
  for (const company of SEED_COMPANIES) {
    const at = (message: string) => `${company.id} scope: ${message}`;
    const scope = company.serviceScope ?? {};
    expectEqual(scope, SCOPE_BRIEF[company.id] ?? {}, at("matches the brief"));
    expect(Object.keys(scope).every((id) => company.modules.some((moduleId) => moduleId === id)), at("narrows only modules it has"));

    const catalog = catalogFor(company, defaults);
    expectEqual(sorted(catalog.modules.map((entry) => entry.module.id)), sorted(company.modules), at("sells from exactly its modules"));
    expect(
      catalog.priceBook.every((item) => company.modules.includes(item.moduleId)) &&
        catalog.templates.every((template) => company.modules.includes(template.moduleId)) &&
        catalog.calculators.every((config) => company.modules.includes(config.moduleId)),
      at("nothing it sells belongs to another module"),
    );
    for (const entry of catalog.modules) {
      const mod = entry.module;
      const granted = scope[mod.id];
      const sells = (message: string) => at(`${mod.id}: ${message}`);
      if (granted) {
        expect(
          granted.length > 0 && isUnique(granted) && granted.every((id) => mod.serviceCategories.some((c) => c.id === id)),
          sells(`granted ${JSON.stringify(granted)} are distinct ${mod.name} categories`),
        );
        expectEqual(ids(entry.categories), sorted(granted), sells("sells exactly the granted categories"));
      } else {
        expect(
          !entry.scoped &&
            entry.categories.length === mod.serviceCategories.length &&
            entry.priceBook.length === mod.priceBook.length &&
            entry.templates.length === mod.estimateTemplates.length &&
            (entry.calculator?.services.length ?? 0) === (mod.calculator?.services.length ?? 0),
          sells("has the whole module"),
        );
      }
      rows.push([
        company.id,
        mod.id,
        describeScope(entry),
        String(entry.priceBook.length),
        String(entry.templates.length),
        String(entry.calculator?.services.length ?? 0),
      ]);
    }
  }
  return `${report.join("\n")}\n${table(rows)}`;
}

/* ── Run ───────────────────────────────────────────────────────────────── */

export default async function run(): Promise<void> {
  checkPlans();
  checkCompanies();
  checkPermissions();
  checkPlatformMetrics();
  checkAuditEvents();
  const catalogNote = await checkModuleCatalog();
  const scopeNote = await checkServiceScope();

  console.log(`\ncompanies (${SEED_COMPANIES.length}) · default ${DEFAULT_COMPANY_ID}`);
  console.log(
    table([
      ["id", "name", "plan", "status", "seats", "mrr", "health", "ghl", "modules"],
      ...SEED_COMPANIES.map((c) => [
        c.id,
        c.name,
        c.plan,
        c.status,
        `${c.seatsUsed}/${c.seatLimit}`,
        money(c.mrr),
        String(c.health),
        c.ghl.status,
        c.modules.join(", "),
      ]),
    ]),
  );

  console.log("\nplatform metrics");
  console.log(
    table([
      ["month", "companies", "new", "churned", "mrr", "users", "sync calls", "errors"],
      ...PLATFORM_METRICS.map((m) => [
        m.month,
        String(m.companies),
        String(m.newCompanies),
        String(m.churned),
        money(m.mrr),
        String(m.activeUsers),
        compact(m.syncCalls),
        percent(m.syncErrorRate, 2),
      ]),
    ]),
  );

  const perKind = AUDIT_KINDS.map((kind) => `${kind} ${AUDIT_EVENTS.filter((e) => e.kind === kind).length}`);
  console.log(`\naudit log: ${AUDIT_EVENTS.length} events · ${perKind.join(" · ")}`);
  console.log(`permissions: ${PERMISSION_KEYS.length} keys in ${PERMISSION_GROUPS.length} groups`);
  console.log(catalogNote);
  console.log("\nservice scope, from the module defaults");
  console.log(scopeNote);

  if (failures.length > 0) {
    const list = failures.map((failure) => `  ✗ ${failure}`).join("\n");
    throw new Error(`${failures.length} of ${checks} seed checks failed:\n${list}`);
  }
  console.log(`\n✓ ${checks} seed checks passed`);
}

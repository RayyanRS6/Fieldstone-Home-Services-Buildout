/**
 * Platform-admin seed data: the 12-month growth series and the audit log.
 *
 * Both are derived from SEED_COMPANIES plus a short platform history (plan
 * upgrades, one suspension, two accounts that have since closed), so the admin
 * console's charts, KPIs and activity feed always agree with the live company
 * list — and with each other.
 */
import {
  addMinutes,
  endOfMonth,
  format,
  min,
  parseISO,
  set,
  startOfMonth,
  sub,
  subDays,
  subMilliseconds,
  subMinutes,
  subMonths,
} from "date-fns";
import { money } from "@/lib/format";
import type { AuditEvent, Company, ModuleId, PlanId, PlatformMonthlyMetric } from "@/types";
import { SEED_COMPANIES } from "./companies";
import { companyMrr, PLAN_BY_ID } from "./plans";

const NOW = new Date();

/** `days` ago at a set time of day. Use with days ≥ 1 so the result is always in the past. */
function daysAgo(days: number, hours: number, minutes: number): Date {
  return set(subDays(NOW, days), { hours, minutes, seconds: 0, milliseconds: 0 });
}

/** A seed company by id. Throws on a typo so a broken reference can't reach the UI. */
function seed(id: string): Company {
  const company = SEED_COMPANIES.find((c) => c.id === id);
  if (!company) throw new Error(`Platform seed: unknown company "${id}"`);
  return company;
}

/** A company timestamp the history below is anchored to. */
function seedTime(iso: string | undefined, what: string): Date {
  if (!iso) throw new Error(`Platform seed: ${what} is missing`);
  return parseISO(iso);
}

const summit = seed("co_summit");
const northwind = seed("co_northwind");
const luxe = seed("co_luxe");
const ironclad = seed("co_ironclad");
const brightwire = seed("co_brightwire");
const clearwater = seed("co_clearwater");
const peak = seed("co_peak");
const harbor = seed("co_harbor");
const evergreen = seed("co_evergreen");

/** What a company's plan and modules cost per month, whether or not it is being billed right now. */
function listPrice(company: Company): number {
  return companyMrr(company.plan, company.modules);
}

/* ── Platform staff ────────────────────────────────────────────────────── */

/** A member of the operator's team (us), as shown in the admin console. */
export interface PlatformStaff {
  name: string;
  role: string;
}

const MAYA = "Maya Okafor";
const DANIEL = "Daniel Reyes";
const PRIYA = "Priya Nair";
const TOM = "Tom Lindqvist";
const SYSTEM = "System";

/** The operator's own team — the people behind the audit log (automated entries are "System"). */
export const PLATFORM_STAFF: PlatformStaff[] = [
  { name: MAYA, role: "Customer success lead" },
  { name: DANIEL, role: "Platform admin" },
  { name: PRIYA, role: "Billing operations" },
  { name: TOM, role: "Integrations engineer" },
];

/* ── Platform history ──────────────────────────────────────────────────── */

/** A plan upgrade: until `at`, the company was on `plan` with `modules`. */
interface Upgrade {
  company: Company;
  at: Date;
  plan: PlanId;
  modules: ModuleId[];
}

/** Peak added renovation and its 16th seat — also the "Plan changed" entry in the audit log. */
const PEAK_UPGRADE: Upgrade = { company: peak, at: daysAgo(20, 10, 20), plan: "growth", modules: ["roofing"] };

const UPGRADES: Upgrade[] = [
  // Summit started with two trades, then added renovation and moved to Scale.
  { company: summit, at: subMonths(NOW, 9), plan: "growth", modules: ["hvac", "plumbing"] },
  // Northwind outgrew Starter's five seats.
  { company: northwind, at: subMonths(NOW, 4), plan: "starter", modules: ["hvac"] },
  PEAK_UPGRADE,
];

/** The one suspension so far: Evergreen, for non-payment, two minutes after its last GoHighLevel sync. */
const EVERGREEN_SUSPENDED_AT = addMinutes(seedTime(evergreen.ghl.lastSyncAt, "Evergreen's last sync"), 2);

/** One account's history — the raw material for the monthly series. */
interface Account {
  joinedAt: Date;
  /** Closed and removed from the platform. */
  leftAt?: Date;
  /** Still an account, but no longer billed or syncing (its team keeps working in the app; changes queue). */
  suspendedAt?: Date;
  /** GoHighLevel connected; absent until onboarding finishes. */
  connectedAt?: Date;
  /** Seats in use today, or on the day the account left. */
  seats: number;
  /** Monthly price today, or when billing stopped. */
  mrr: number;
  /** An earlier, cheaper plan: the account paid `mrr` until `until`. */
  before?: { until: Date; mrr: number };
}

function formerAccount(joinedAt: Date, leftAt: Date, seats: number, mrr: number): Account {
  return { joinedAt, leftAt, connectedAt: joinedAt, seats, mrr };
}

/**
 * Accounts that have since closed. They are not in SEED_COMPANIES, but they
 * were customers during the window, so the series shows honest churn.
 */
const FORMER_ACCOUNTS: Account[] = [
  // A four-person plumbing shop on Starter that left after nine months.
  formerAccount(sub(NOW, { months: 15 }), sub(NOW, { months: 5, days: 20 }), 4, companyMrr("starter", ["plumbing"])),
  // A three-person electrical crew that tried Starter for one busy season.
  formerAccount(
    sub(NOW, { months: 6, days: 12 }),
    sub(NOW, { months: 1, days: 26 }),
    3,
    companyMrr("starter", ["electrical"]),
  ),
];

const ACCOUNTS: Account[] = [
  ...SEED_COMPANIES.map((company): Account => {
    const upgrade = UPGRADES.find((u) => u.company === company);
    return {
      joinedAt: parseISO(company.createdAt),
      suspendedAt: company === evergreen ? EVERGREEN_SUSPENDED_AT : undefined,
      connectedAt: company.ghl.connectedAt ? parseISO(company.ghl.connectedAt) : undefined,
      seats: company.seatsUsed,
      mrr: listPrice(company),
      before: upgrade && { until: upgrade.at, mrr: companyMrr(upgrade.plan, upgrade.modules) },
    };
  }),
  ...FORMER_ACCOUNTS,
];

/** True once `when` has happened as of `at`. */
function reached(when: Date | undefined, at: Date): boolean {
  return when !== undefined && when.getTime() <= at.getTime();
}

function onPlatform(account: Account, at: Date): boolean {
  return reached(account.joinedAt, at) && !reached(account.leftAt, at);
}

/** On the platform and not suspended: billed (paid seats) and syncing. */
function operating(account: Account, at: Date): boolean {
  return onPlatform(account, at) && !reached(account.suspendedAt, at);
}

function mrrAt(account: Account, at: Date): number {
  if (!operating(account, at)) return 0;
  return account.before && !reached(account.before.until, at) ? account.before.mrr : account.mrr;
}

/** Teams grow into their seats: an account starts at about 60% of the headcount it ends up with. */
function seatsAt(account: Account, at: Date): number {
  if (!operating(account, at)) return 0;
  const start = account.joinedAt.getTime();
  const end = (account.leftAt ?? NOW).getTime();
  const progress = end > start ? Math.min(1, (at.getTime() - start) / (end - start)) : 1;
  return Math.round(account.seats * (0.6 + 0.4 * progress));
}

/* ── Monthly series ────────────────────────────────────────────────────── */

// GoHighLevel API volume per month: a steady reconciliation load per connected account plus
// per-seat activity, which was 2% lower for each month back as teams adopted more of the product.
const CALLS_PER_ACCOUNT = 6180;
const CALLS_PER_SEAT = 1143;
const SEAT_ADOPTION_STEP = 0.02;

/**
 * Share of GoHighLevel calls that failed, oldest → newest (one entry per month
 * in the series). It falls as the integration matures; the bumps are a
 * GoHighLevel rate-limit change and, this month, Clearwater's failing webhooks.
 */
const SYNC_ERROR_RATE = [
  0.0112, 0.0104, 0.0089, 0.0093, 0.0078, 0.0064, 0.0071, 0.0055, 0.0047, 0.0041, 0.0038, 0.0052,
];

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

/**
 * The last 12 calendar months, oldest first; the last entry is the current
 * month and matches the live company list.
 *
 * - `mrr`, `companies` and `activeUsers` are snapshots at month end (now, for
 *   the current month). `mrr` is the sum of what each company pays, a trial
 *   counted at the price it converts at. A suspended account still counts as
 *   a company but adds no MRR and no paid seats (`activeUsers` counts the
 *   seats in use on billed accounts; a suspended team still works in the app).
 * - `newCompanies` / `churned` count accounts opened / closed in the month, so
 *   `companies` always moves by exactly `newCompanies - churned`.
 * - `syncCalls` is the monthly run rate at the snapshot, so the current month
 *   reads as a full month rather than a month-to-date stub.
 */
export const PLATFORM_METRICS: PlatformMonthlyMetric[] = SYNC_ERROR_RATE.map((syncErrorRate, index, all) => {
  const monthsBack = all.length - 1 - index;
  const start = subMonths(startOfMonth(NOW), monthsBack);
  const previousEnd = subMilliseconds(start, 1);
  const asOf = min([endOfMonth(start), NOW]);
  const during = (when: Date | undefined) => reached(when, asOf) && !reached(when, previousEnd);

  const syncing = ACCOUNTS.filter((a) => operating(a, asOf) && reached(a.connectedAt, asOf));
  const callsPerSeat = CALLS_PER_SEAT * (1 - SEAT_ADOPTION_STEP * monthsBack);

  return {
    month: format(start, "yyyy-MM"),
    label: format(start, "MMM"),
    mrr: sum(ACCOUNTS.map((a) => mrrAt(a, asOf))),
    companies: ACCOUNTS.filter((a) => onPlatform(a, asOf)).length,
    newCompanies: ACCOUNTS.filter((a) => during(a.joinedAt)).length,
    churned: ACCOUNTS.filter((a) => during(a.leftAt)).length,
    activeUsers: sum(ACCOUNTS.map((a) => seatsAt(a, asOf))),
    syncCalls: Math.round(sum(syncing.map((a) => CALLS_PER_ACCOUNT + seatsAt(a, asOf) * callsPerSeat))),
    syncErrorRate,
  };
});

/* ── Audit log ─────────────────────────────────────────────────────────── */

type AuditEntry = Omit<AuditEvent, "id">;

/** One log line. For a company-scoped entry the target leads with the company name. */
function entry(
  kind: AuditEvent["kind"],
  at: Date,
  actor: string,
  action: string,
  detail: string,
  company?: Company,
): AuditEntry {
  return {
    at: at.toISOString(),
    actor,
    action,
    target: company ? `${company.name} · ${detail}` : detail,
    kind,
    ...(company && { companyId: company.id }),
  };
}

/** A billing run entry: "Summit Home Services · INV-1096 · $749", plus a note such as why it failed. */
function invoiceEntry(at: Date, action: string, company: Company, number: string, note?: string): AuditEntry {
  const detail = [number, money(listPrice(company)), note].filter(Boolean).join(" · ");
  return entry("billing", at, SYSTEM, action, detail, company);
}

function planName(plan: PlanId): string {
  return PLAN_BY_ID[plan].name;
}

const harborCreatedAt = parseISO(harbor.createdAt);
const brightwireCreatedAt = parseISO(brightwire.createdAt);
const brightwireConnectedAt = seedTime(brightwire.ghl.connectedAt, "BrightWire's GoHighLevel connection");

// The two invoices that went unpaid — each is retried under the same number.
const EVERGREEN_INVOICE = "INV-1095";
const CLEARWATER_INVOICE = "INV-1099";

/** Grouped by storyline for readability; sorted into log order below. */
const AUDIT_ENTRIES: AuditEntry[] = [
  // Harbor Home Pros signs up and starts onboarding.
  entry("company", harborCreatedAt, MAYA, "Company created", `${planName(harbor.plan)} plan`, harbor),
  entry("module", addMinutes(harborCreatedAt, 2), MAYA, "Module activated", "HVAC", harbor),
  entry("module", addMinutes(harborCreatedAt, 2), MAYA, "Module activated", "Plumbing", harbor),
  entry("module", addMinutes(harborCreatedAt, 3), MAYA, "Module activated", "Electrical", harbor),
  entry("user", addMinutes(harborCreatedAt, 17), MAYA, "Owner invited", harbor.ownerName, harbor),
  entry("user", daysAgo(1, 11, 5), MAYA, "Users invited", `${harbor.seatsUsed - 1} team members`, harbor),
  entry("integration", daysAgo(1, 16, 42), TOM, "Connection requested", "waiting on a private integration token", harbor),

  // BrightWire Electric starts its trial and connects GoHighLevel the same afternoon.
  entry("company", brightwireCreatedAt, MAYA, "Company created", `14-day trial on ${planName(brightwire.plan)}`, brightwire),
  entry("module", addMinutes(brightwireCreatedAt, 2), MAYA, "Module activated", "Electrical", brightwire),
  entry("user", addMinutes(brightwireCreatedAt, 4), MAYA, "Owner invited", brightwire.ownerName, brightwire),
  entry("integration", brightwireConnectedAt, TOM, "GoHighLevel connected", `location ${brightwire.ghl.locationId}`, brightwire),
  entry(
    "integration",
    addMinutes(brightwireConnectedAt, 31),
    SYSTEM,
    "Initial sync completed",
    "contacts, pipeline and calendar imported",
    brightwire,
  ),
  entry("user", daysAgo(4, 11, 48), MAYA, "Users invited", `${brightwire.seatsUsed - 1} team members`, brightwire),

  // Clearwater's card is declined, then its webhooks start failing.
  invoiceEntry(daysAgo(9, 6, 0), "Invoice payment failed", clearwater, CLEARWATER_INVOICE, "card declined"),
  invoiceEntry(daysAgo(6, 6, 0), "Payment retry failed", clearwater, CLEARWATER_INVOICE, "attempt 2 of 3"),
  entry("company", daysAgo(6, 6, 1), SYSTEM, "Marked past due", `${money(listPrice(clearwater))} outstanding`, clearwater),
  entry("billing", daysAgo(1, 9, 30), PRIYA, "Payment reminder sent", `sent to ${clearwater.ownerName}`, clearwater),
  entry(
    "integration",
    subMinutes(NOW, 125),
    SYSTEM,
    "Connection degraded",
    `${clearwater.ghl.errors24h} sync errors in 24 hours`,
    clearwater,
  ),

  // Evergreen runs out of payment retries and is suspended. A suspension pauses GoHighLevel — sync, workflows and
  // everything customer-facing — while the team keeps working in the app; its changes queue until it is reinstated.
  invoiceEntry(daysAgo(24, 6, 0), "Invoice payment failed", evergreen, EVERGREEN_INVOICE, "card expired"),
  invoiceEntry(daysAgo(20, 6, 0), "Payment retry failed", evergreen, EVERGREEN_INVOICE, "attempt 2 of 3"),
  invoiceEntry(daysAgo(16, 6, 0), "Payment retry failed", evergreen, EVERGREEN_INVOICE, "attempt 3 of 3"),
  entry("company", EVERGREEN_SUSPENDED_AT, PRIYA, "Company suspended", `invoice ${EVERGREEN_INVOICE} unpaid`, evergreen),
  entry("integration", addMinutes(EVERGREEN_SUSPENDED_AT, 1), SYSTEM, "Token revoked", `token ending in ${evergreen.ghl.tokenLast4}`, evergreen),
  entry(
    "integration",
    addMinutes(EVERGREEN_SUSPENDED_AT, 1),
    SYSTEM,
    "GoHighLevel sync and automations paused",
    "the team keeps working; changes queue until reinstated",
    evergreen,
  ),

  // Peak upgrades and adds a second trade.
  entry("company", PEAK_UPGRADE.at, MAYA, "Plan changed", `${planName(PEAK_UPGRADE.plan)} → ${planName(peak.plan)}`, peak),
  entry("module", addMinutes(PEAK_UPGRADE.at, 2), MAYA, "Module activated", "Renovation", peak),
  invoiceEntry(daysAgo(4, 6, 0), "Invoice paid", peak, "INV-1100"),

  // Summit pilots electrical for two weeks, and has its token rotated.
  entry("integration", daysAgo(26, 11, 30), SYSTEM, "Rate limit warning", "reached 82% of the GoHighLevel burst limit", summit),
  invoiceEntry(daysAgo(23, 6, 0), "Invoice paid", summit, "INV-1096"),
  entry("module", daysAgo(19, 15, 33), MAYA, "Module activated", "Electrical", summit),
  entry("integration", daysAgo(8, 13, 27), TOM, "Token rotated", `new token ends in ${summit.ghl.tokenLast4}`, summit),
  entry("module", daysAgo(6, 16, 5), MAYA, "Module deactivated", "Electrical", summit),

  // Routine billing and account upkeep.
  invoiceEntry(daysAgo(27, 6, 0), "Invoice paid", luxe, "INV-1094"),
  entry("integration", daysAgo(17, 11, 15), TOM, "Scopes updated", "added conversations/message.write", northwind),
  entry("company", daysAgo(15, 13, 10), MAYA, "Company details updated", "billing contact changed", ironclad),
  invoiceEntry(daysAgo(14, 6, 0), "Invoice paid", ironclad, "INV-1097"),
  invoiceEntry(daysAgo(11, 6, 0), "Invoice paid", northwind, "INV-1098"),

  // Platform staff and security.
  entry("security", daysAgo(28, 10, 5), DANIEL, "Two-factor authentication required", "All platform staff"),
  entry("user", daysAgo(22, 9, 15), DANIEL, "Staff member invited", `${TOM} · Support`),
  entry("security", daysAgo(22, 9, 41), TOM, "Two-factor authentication enabled", "Authenticator app"),
  entry("user", daysAgo(21, 15, 48), DANIEL, "Role changed", `${TOM} · Support → Integrations engineer`),
  entry("security", daysAgo(13, 14, 20), DANIEL, "Support access started", "read-only for 60 minutes", luxe),
  entry("security", daysAgo(10, 9, 44), SYSTEM, "Sign-in blocked", `${PRIYA} · 5 failed attempts from 203.0.113.42`),
  entry("security", daysAgo(10, 10, 12), PRIYA, "Password reset", "Confirmed with two-factor authentication"),
  entry("security", daysAgo(3, 9, 2), PRIYA, "Admin sign-in", "Safari on macOS · Denver, CO"),
  entry("security", subMinutes(NOW, 38), DANIEL, "Admin sign-in", "Chrome on macOS · Austin, TX"),
];

/**
 * The platform audit log for the last 30 days, newest first.
 *
 * `action` is a short event name ("Module activated") and `target` is
 * self-contained: for an entry about a company it is always
 * `"<Company name> · <detail>"`, with `companyId` set for linking and
 * filtering. Ids rise with time, like an append-only log.
 */
export const AUDIT_EVENTS: AuditEvent[] = [...AUDIT_ENTRIES]
  .sort((a, b) => a.at.localeCompare(b.at))
  .map((event, index) => ({ id: `aud_${1201 + index}`, ...event }))
  .reverse();

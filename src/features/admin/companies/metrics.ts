/**
 * Pure selectors behind the platform admin's overview, company list and
 * company detail. Everything is derived from the live company list (so a
 * module switch or a plan change shows up everywhere at once) plus the
 * platform seed history in `@/data/platform`.
 */
import { addMonths, differenceInCalendarDays, parseISO, setDate, startOfDay, subMonths } from "date-fns";
import { paths } from "@/app/paths";
import { SEED_COMPANIES } from "@/data/companies";
import type { Tone } from "@/data/labels";
import { LIVE_MODULES } from "@/data/modules";
import { MODULE_ADDON_PRICE, PLAN_BY_ID } from "@/data/plans";
import { PLATFORM_METRICS } from "@/data/platform";
import { money, plural } from "@/lib/format";
import type { Company, CompanyStatus, GhlStatus, ModuleId, PlanId } from "@/types";

/** "Summit Home Services’" · "Luxe Bath & Remodel’s" */
export function possessive(name: string): string {
  return /s$/i.test(name) ? `${name}’` : `${name}’s`;
}

/* ── Health ────────────────────────────────────────────────────────────── */

export interface HealthMeta {
  tone: Extract<Tone, "success" | "warning" | "error">;
  label: string;
}

/** 0–100 account health → tone and a word for it. */
export function healthMeta(health: number): HealthMeta {
  if (health >= 80) return { tone: "success", label: "Healthy" };
  if (health >= 50) return { tone: "warning", label: "Needs care" };
  return { tone: "error", label: "At risk" };
}

/* ── Billing ───────────────────────────────────────────────────────────── */

export interface ModuleSplit {
  /** Modules the plan covers. */
  included: ModuleId[];
  /** Modules billed as add-ons, with their monthly price. */
  addOns: { moduleId: ModuleId; price: number }[];
}

/**
 * Which modules the plan covers and which bill as add-ons — the same rule as
 * `companyMrr`: the plan absorbs the priciest modules, the cheapest are billed.
 */
export function splitModules(plan: PlanId, modules: readonly ModuleId[]): ModuleSplit {
  const ranked = [...new Set(modules)].sort((a, b) => MODULE_ADDON_PRICE[b] - MODULE_ADDON_PRICE[a]);
  const { modulesIncluded } = PLAN_BY_ID[plan];
  return {
    included: ranked.slice(0, modulesIncluded),
    addOns: ranked.slice(modulesIncluded).map((moduleId) => ({ moduleId, price: MODULE_ADDON_PRICE[moduleId] })),
  };
}

/** A company that pays and works on the platform right now. */
export function isOperating(company: Pick<Company, "status">): boolean {
  return company.status !== "suspended";
}

/* ── Platform KPIs ─────────────────────────────────────────────────────── */

export interface PlatformKpis {
  mrr: number;
  mrrDelta: number;
  mrrTrend: number[];
  companies: number;
  companiesDelta: number;
  companiesTrend: number[];
  active: number;
  trial: number;
  seatsUsed: number;
  seatCapacity: number;
  seatsDelta: number;
  seatsTrend: number[];
  /** Companies with a live GoHighLevel connection (connected or degraded). */
  connected: number;
  syncErrorRate: number;
  syncErrorDelta: number;
  syncErrorTrend: number[];
}

function ratioChange(current: number, previous: number | undefined): number {
  if (!previous) return 0;
  return (current - previous) / Math.abs(previous);
}

/** Headline numbers, with the live company list standing in for the current month. */
export function platformKpis(companies: readonly Company[]): PlatformKpis {
  const operating = companies.filter(isOperating);
  const mrr = companies.reduce((total, company) => total + company.mrr, 0);
  const seatsUsed = operating.reduce((total, company) => total + company.seatsUsed, 0);
  const seatCapacity = operating.reduce((total, company) => total + company.seatLimit, 0);
  const connected = companies.filter((c) => c.ghl.status === "connected" || c.ghl.status === "degraded").length;
  const previous = PLATFORM_METRICS.at(-2);
  const current = PLATFORM_METRICS.at(-1);
  const history = PLATFORM_METRICS.slice(0, -1);

  return {
    mrr,
    mrrDelta: ratioChange(mrr, previous?.mrr),
    mrrTrend: [...history.map((m) => m.mrr), mrr],
    companies: companies.length,
    companiesDelta: ratioChange(companies.length, previous?.companies),
    companiesTrend: [...history.map((m) => m.companies), companies.length],
    active: companies.filter((c) => c.status === "active").length,
    trial: companies.filter((c) => c.status === "trial").length,
    seatsUsed,
    seatCapacity,
    seatsDelta: ratioChange(seatsUsed, previous?.activeUsers),
    seatsTrend: [...history.map((m) => m.activeUsers), seatsUsed],
    connected,
    syncErrorRate: current?.syncErrorRate ?? 0,
    syncErrorDelta: ratioChange(current?.syncErrorRate ?? 0, previous?.syncErrorRate),
    syncErrorTrend: PLATFORM_METRICS.map((m) => m.syncErrorRate),
  };
}

/** The monthly series for the growth chart; the current month follows the live company list. */
export function growthSeries(companies: readonly Company[]): {
  label: string;
  mrr: number;
  companies: number;
  newCompanies: number;
  churned: number;
}[] {
  const liveMrr = companies.reduce((total, company) => total + company.mrr, 0);
  const last = PLATFORM_METRICS.length - 1;
  return PLATFORM_METRICS.map((metric, index) => {
    if (index !== last) {
      return {
        label: metric.label,
        mrr: metric.mrr,
        companies: metric.companies,
        newCompanies: metric.newCompanies,
        churned: metric.churned,
      };
    }
    // Accounts created in this session joined this month.
    const added = Math.max(0, companies.length - metric.companies);
    return {
      label: metric.label,
      mrr: liveMrr,
      companies: companies.length,
      newCompanies: metric.newCompanies + added,
      churned: metric.churned,
    };
  });
}

/* ── Industry adoption and plan mix ────────────────────────────────────── */

export interface ModuleAdoption {
  moduleId: ModuleId;
  /** Companies the module is activated for — suspended ones included, as on /admin/modules. */
  companies: number;
  /** Monthly add-on revenue this module brings in (where a plan doesn't cover it; nothing while suspended). */
  addOnMrr: number;
}

export function moduleAdoption(companies: readonly Company[]): ModuleAdoption[] {
  return LIVE_MODULES.map((mod) => {
    const using = companies.filter((c) => c.modules.includes(mod.id));
    const addOnMrr = using.filter(isOperating).reduce((total, company) => {
      const billed = splitModules(company.plan, company.modules).addOns.find((a) => a.moduleId === mod.id);
      return total + (billed?.price ?? 0);
    }, 0);
    return { moduleId: mod.id, companies: using.length, addOnMrr };
  });
}

export interface PlanShare {
  plan: PlanId;
  companies: number;
  mrr: number;
  /** Share of platform MRR, 0–1. */
  share: number;
}

export function planMix(companies: readonly Company[]): PlanShare[] {
  const total = companies.reduce((sum, company) => sum + company.mrr, 0);
  return (Object.keys(PLAN_BY_ID) as PlanId[]).map((plan) => {
    const onPlan = companies.filter((c) => c.plan === plan);
    const mrr = onPlan.reduce((sum, company) => sum + company.mrr, 0);
    return { plan, companies: onPlan.length, mrr, share: total > 0 ? mrr / total : 0 };
  });
}

/* ── Needs attention ───────────────────────────────────────────────────── */

/** Detail tabs of a company, as they appear in `?tab=`. */
export type CompanyTab = "overview" | "industries" | "ghl" | "users" | "billing" | "activity";

export const COMPANY_TABS: readonly CompanyTab[] = ["overview", "industries", "ghl", "users", "billing", "activity"];

/** The query param that holds the detail tab. */
export const TAB_PARAM = "tab";

/** A company's detail page, opened on one tab. */
export function companyTabHref(companyId: string, tab: CompanyTab = "overview"): string {
  const base = paths.admin.company(companyId);
  return tab === "overview" ? base : `${base}?${new URLSearchParams({ [TAB_PARAM]: tab }).toString()}`;
}

export type AttentionKind = "past_due" | "ghl_down" | "ghl_degraded" | "trial_ending" | "ghl_pending" | "suspended";

export interface AttentionItem {
  id: string;
  kind: AttentionKind;
  company: Company;
  /** The issue in a few words, for the badge. */
  badge: string;
  /** One line about it. */
  detail: string;
  tone: Tone;
  tab: CompanyTab;
}

const KIND_ORDER: Record<AttentionKind, number> = {
  past_due: 0,
  ghl_down: 1,
  ghl_degraded: 2,
  trial_ending: 3,
  ghl_pending: 4,
  suspended: 5,
};

/** A trial counts as ending soon inside this many days. */
export const TRIAL_WARNING_DAYS = 14;

export function trialDaysLeft(company: Pick<Company, "trialEndsAt">, now: Date): number | undefined {
  return company.trialEndsAt ? differenceInCalendarDays(parseISO(company.trialEndsAt), now) : undefined;
}

/** "Ends in 9 days" · "Ends tomorrow" · "Ends today" · "Ended" */
export function trialEndsLabel(daysLeft: number): string {
  if (daysLeft > 1) return `Ends in ${daysLeft} days`;
  if (daysLeft === 1) return "Ends tomorrow";
  return daysLeft === 0 ? "Ends today" : "Ended";
}

/** Every account that needs a person from our side, worst first. */
export function attentionItems(companies: readonly Company[], now: Date): AttentionItem[] {
  const items: AttentionItem[] = [];
  for (const company of companies) {
    const add = (item: Omit<AttentionItem, "id" | "company">): void => {
      items.push({ ...item, id: `${company.id}:${item.kind}`, company });
    };
    if (company.status === "suspended") {
      // A suspension explains the dead connection too — one row, not two.
      add({
        kind: "suspended",
        badge: "Suspended",
        detail: "Billing stopped · sync and automations paused",
        tone: "neutral",
        tab: "billing",
      });
      continue;
    }
    if (company.status === "past_due") {
      add({
        kind: "past_due",
        badge: "Past due",
        detail: `${money(company.mrr)} invoice unpaid · card declined`,
        tone: "error",
        tab: "billing",
      });
    }
    if (company.ghl.status === "disconnected") {
      add({
        kind: "ghl_down",
        badge: "Disconnected",
        detail: "GoHighLevel is disconnected — changes are queued",
        tone: "error",
        tab: "ghl",
      });
    } else if (company.ghl.status === "degraded") {
      add({
        kind: "ghl_degraded",
        badge: "Degraded",
        detail: `${plural(company.ghl.errors24h, "sync error")} in the last 24 hours`,
        tone: "warning",
        tab: "ghl",
      });
    } else if (company.ghl.status === "pending") {
      add({
        kind: "ghl_pending",
        badge: "Not connected",
        detail:
          company.status === "onboarding"
            ? "Onboarding without GoHighLevel — waiting on a token"
            : "GoHighLevel isn't connected yet",
        tone: "warning",
        tab: "ghl",
      });
    }
    const daysLeft = company.status === "trial" ? trialDaysLeft(company, now) : undefined;
    if (daysLeft !== undefined && daysLeft <= TRIAL_WARNING_DAYS) {
      add({
        kind: "trial_ending",
        badge: daysLeft > 0 ? `Trial · ${daysLeft}d left` : "Trial ended",
        detail: `${PLAN_BY_ID[company.plan].name} trial · converts at ${money(company.mrr)}/mo`,
        tone: "info",
        tab: "billing",
      });
    }
  }
  return items.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
}

/** Companies with at least one attention item. */
export function attentionCompanyIds(items: readonly AttentionItem[]): Set<string> {
  return new Set(items.map((item) => item.company.id));
}

/* ── Filters ───────────────────────────────────────────────────────────── */

export const COMPANY_STATUSES: readonly CompanyStatus[] = ["active", "trial", "onboarding", "past_due", "suspended"];
export const GHL_STATUSES: readonly GhlStatus[] = ["connected", "degraded", "disconnected", "pending"];

/* ── Invoices ──────────────────────────────────────────────────────────── */

export type InvoiceStatus = "paid" | "past_due" | "unpaid";

export interface Invoice {
  number: string;
  date: Date;
  amount: number;
  status: InvoiceStatus;
}

/** The newest invoice the audit log names (`latestInvoice` in ./audit): its number and when it was issued. */
export interface LatestInvoice {
  number: number;
  issuedAt: Date;
}

/** Invoices issued per monthly billing run across the platform — numbers step back by this much a month. */
const INVOICES_PER_RUN = 7;

/**
 * The company's billing day in a month: the day it signed up (28 at most, so
 * every month has it).
 */
function billingDate(createdAt: Date, monthsAfter: number): Date {
  return setDate(addMonths(createdAt, monthsAfter), Math.min(createdAt.getDate(), 28));
}

/**
 * True while the account still owes its latest invoice: it came into the demo
 * past due or suspended for non-payment (Clearwater, Evergreen) and has not been
 * brought back since. An account suspended here for another reason paid its bills.
 */
export function owesLatestInvoice(company: Pick<Company, "id" | "status">): boolean {
  const seeded = SEED_COMPANIES.find((seed) => seed.id === company.id);
  const behind = (status: CompanyStatus): boolean => status === "past_due" || status === "suspended";
  return seeded !== undefined && behind(seeded.status) && behind(company.status);
}

/**
 * The last six invoices, newest first — deterministic for a company. Billing
 * starts once an account leaves its trial or onboarding, so those have none.
 * When the audit log names the company's latest invoice (`latest`), the
 * invoices are dated a month apart back from it, so the Billing and Activity
 * tabs tell one story; otherwise (an account created in the console) they fall
 * on its sign-up day.
 */
export function invoicesFor(
  company: Pick<Company, "id" | "createdAt" | "status">,
  amount: number,
  latest: LatestInvoice | undefined,
  now: Date,
): Invoice[] {
  if (company.status === "trial" || company.status === "onboarding") return [];
  const createdAt = parseISO(company.createdAt);
  let recent: Date[];
  if (latest) {
    const firstDay = startOfDay(createdAt);
    recent = [];
    for (let k = 0; k < 6; k += 1) {
      const date = subMonths(latest.issuedAt, k);
      if (date.getTime() < firstDay.getTime()) break;
      recent.push(date);
    }
  } else {
    const dates: Date[] = [];
    for (let k = 0; ; k += 1) {
      const date = billingDate(createdAt, k);
      if (date.getTime() > now.getTime()) break;
      dates.push(date);
    }
    recent = dates.slice(-6).reverse();
  }
  const base = latest?.number ?? 1090;
  const owes = owesLatestInvoice(company);
  return recent.map((date, index) => ({
    number: `INV-${base - index * INVOICES_PER_RUN}`,
    date,
    amount,
    status: index === 0 && owes ? (company.status === "past_due" ? "past_due" : "unpaid") : "paid",
  }));
}

/** When the next invoice is issued: the next billing day after now, a month on from `latest` when there is one. */
export function nextInvoiceDate(
  company: Pick<Company, "createdAt" | "trialEndsAt" | "status">,
  now: Date,
  latest?: LatestInvoice,
): Date | undefined {
  if (company.status === "suspended") return undefined;
  if (company.status === "trial" && company.trialEndsAt) return parseISO(company.trialEndsAt);
  if (latest) {
    for (let k = 1; k < 600; k += 1) {
      const date = addMonths(latest.issuedAt, k);
      if (date.getTime() > now.getTime()) return date;
    }
    return undefined;
  }
  const createdAt = parseISO(company.createdAt);
  for (let k = 0; k < 600; k += 1) {
    const date = billingDate(createdAt, k);
    if (date.getTime() > now.getTime()) return date;
  }
  return undefined;
}

/**
 * The workspace a company gets the moment the platform admin creates it: its
 * owner, its own copies of the catalog it was granted (price book, estimate
 * templates, and calculators waiting to be reviewed and published), the
 * default GoHighLevel workflows switched off, its settings — and no history.
 * No customers, pipeline, schedule, estimates, jobs, expenses or inbox; zeros
 * in every chart. A welcome notification points at the first steps.
 *
 * Deterministic: the same company at the same moment gets the same workspace.
 * The seeded demo companies come from `generateWorkspace` instead.
 */
import { paths } from "@/app/paths";
import { BRAND } from "@/config/brand";
import { initials } from "@/lib/format";
import type {
  ActivityItem,
  AppNotification,
  Company,
  DailyMetric,
  MonthlyMetric,
  RolePermissions,
  SyncEvent,
  TeamMember,
  TeamRole,
  WorkspaceData,
} from "@/types";
import { createAutomations } from "./gen/automations";
import { buildTrades } from "./gen/catalog";
import { BUSINESS_HOURS, label } from "./gen/clock";
import { createContext } from "./gen/context";
import { ESTIMATE_VALID_DAYS } from "./gen/estimates";
import { metroFor } from "./gen/geo";
import { hueOf } from "./gen/names";
import { MODULE_BY_ID } from "./modules";
import { DEFAULT_ROLE_PERMISSIONS } from "./permissions";

/** A starting rate for the owner's own hours on a job, until the company sets its own on the team page. */
const OWNER_HOURLY_RATE = 85;

const COUNT_WORDS = ["no", "one", "two", "three"];

/** "a", "a and b", "a, b, and c" */
function listOf(items: string[]): string {
  if (items.length <= 2) return items.join(" and ");
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

/** A company's own copy of the default role → permission matrix. */
function rolePermissions(): RolePermissions {
  const roles = Object.keys(DEFAULT_ROLE_PERMISSIONS) as TeamRole[];
  return Object.fromEntries(roles.map((role) => [role, [...DEFAULT_ROLE_PERMISSIONS[role]]])) as RolePermissions;
}

/** Create the workspace of a company that has just been added on the platform. */
export function createEmptyWorkspace(company: Company, now: Date = new Date()): WorkspaceData {
  const ctx = createContext(company, now);
  const { clock, tag } = ctx;
  const at = clock.iso(clock.nowMs);
  // The same copies a module activation hands out: company-prefixed ids, local prices, the granted scope only.
  const trades = buildTrades(company, metroFor(company), 0);
  const { ghl } = company;

  const owner: TeamMember = {
    id: `mem_${tag}_01`,
    companyId: company.id,
    name: company.ownerName,
    initials: initials(company.ownerName),
    hue: hueOf(company.ownerName),
    role: "owner",
    title: trades.length === 1 ? trades[0].profile.ownerTitle : trades.length > 1 ? "Owner & General Manager" : "Owner",
    email: company.ownerEmail,
    phone: company.phone,
    skills: company.modules.filter((id) => MODULE_BY_ID[id].status === "live"),
    status: "available",
    joinedAt: company.createdAt,
    hourlyRate: OWNER_HOURLY_RATE,
    stats: { jobsCompleted: 0, visitsCompleted: 0, revenueMtd: 0, rating: 0, onTimeRate: 0, utilization: 0, closeRate: 0 },
  };

  const calculators = Object.fromEntries(
    // Nothing is public until the company has checked its prices.
    trades.flatMap((trade) => (trade.calculator ? [[trade.id, { ...trade.calculator, published: false }]] : [])),
  );
  const calculatorCount = Object.keys(calculators).length;

  // The default workflows, installed and switched off: nothing has run yet.
  const automations = createAutomations(ctx).list.map((automation) => ({ ...automation, enabled: false, runs30d: 0, successRate: 1 }));

  const monthly = Array.from({ length: 12 }, (_, index): MonthlyMetric => {
    const from = clock.monthStart(index - 11);
    return {
      month: label.monthKey(from),
      label: label.monthShort(from),
      leads: 0,
      siteVisits: 0,
      estimatesSent: 0,
      estimatesAccepted: 0,
      jobsCompleted: 0,
      revenue: 0,
      expenses: 0,
      revenueByModule: {},
    };
  });
  const daily = Array.from({ length: 30 }, (_, index): DailyMetric => {
    const day = clock.at(index - 29, 0);
    return { date: label.dateKey(day), label: label.date(day), leads: 0, revenue: 0, jobsCompleted: 0 };
  });

  // What is left to do before the first customer, in order. A connection made at signup is one step fewer.
  const steps = [
    ...(ghl.status === "connected" ? [] : [{ task: "connect GoHighLevel", href: paths.app.settingsTab("integrations") }]),
    ...(calculatorCount > 0 ? [{ task: `review and publish your price ${calculatorCount > 1 ? "calculators" : "calculator"}`, href: paths.app.calculator }] : []),
    { task: "invite your team", href: paths.app.team },
  ];
  const welcome: AppNotification = {
    id: `ntf_${tag}_01`,
    companyId: company.id,
    at,
    kind: "team",
    title: `Welcome to ${BRAND.name}`,
    body: `Get set up in ${COUNT_WORDS[steps.length]} ${steps.length === 1 ? "step" : "steps"}: ${listOf(steps.map((step) => step.task))}.`,
    read: false,
    href: steps[0].href,
  };
  const created: ActivityItem = {
    id: `act_${tag}_001`,
    companyId: company.id,
    at,
    kind: "team",
    actorId: owner.id,
    text: "created the workspace",
    href: paths.app.settingsTab("company"),
  };

  const linked = [ghl.pipelineName && `pipeline “${ghl.pipelineName}”`, ghl.calendarName && `calendar “${ghl.calendarName}”`].filter((part) => part !== "");
  const syncEvents: SyncEvent[] =
    ghl.status === "connected"
      ? [
          {
            id: `sync_${tag}_001`,
            companyId: company.id,
            at,
            direction: "pull",
            entity: "contact",
            action: "Full sync",
            summary: linked.length > 0 ? `First sync with GoHighLevel: ${listOf(linked)} linked` : "First sync with GoHighLevel completed",
            detail: "GET /contacts · GET /opportunities/search · GET /calendars/events · 200",
            status: "success",
            durationMs: 3 * (ghl.avgLatencyMs > 0 ? ghl.avgLatencyMs : 240),
          },
        ]
      : [];

  return {
    companyId: company.id,
    team: [owner],
    customers: [],
    leads: [],
    appointments: [],
    estimates: [],
    jobs: [],
    expenses: [],
    conversations: [],
    automations,
    syncEvents,
    activity: [created],
    notifications: [welcome],
    analytics: { generatedAt: clock.iso(clock.nowMs), monthly, daily, leadsBySource: [] },
    priceBook: trades.flatMap((trade) => trade.priceBook),
    estimateTemplates: trades.flatMap((trade) => trade.templates.map((template) => ({ ...template, usageCount: 0 }))),
    calculators,
    settings: {
      taxRate: ctx.metro.taxRate,
      estimateValidDays: ESTIMATE_VALID_DAYS,
      estimatePrefix: "EST",
      jobPrefix: "JOB",
      businessHours: { ...BUSINESS_HOURS },
      disabledServiceCategoryIds: [],
      rolePermissions: rolePermissions(),
    },
  };
}

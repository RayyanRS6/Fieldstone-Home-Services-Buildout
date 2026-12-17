/**
 * The business behind a workspace, and the analytics series that report it.
 *
 * The records (customers, leads, estimates, jobs, expenses) are the company's
 * recent working set — a few dozen of each. The analytics describe the WHOLE
 * business at its real size: every service call, replacement and remodel.
 * `planBusiness` sizes it once per workspace, before the records that report
 * on it (expenses, the team's month to date, the series themselves):
 *
 *   level    each field technician bills what the trade typically does in a
 *            month — HVAC, plumbing and electrical service $22–32K, a roofing
 *            field person $35–60K, a remodeling one $30–45K — weighted by the
 *            company's trade mix. A shop with no technicians counts the owner
 *            as part of one, so a tiny company shrinks instead of hitting a floor.
 *   season   each trade's curve for the company's climate, a little growth and
 *            a little month-to-month luck. The month in progress is its
 *            forecast times the share of the month that has elapsed.
 *   volume   jobs from each trade's average ticket (many small service tickets
 *            and some replacements; a few large roofs and remodels), and leads,
 *            site visits, estimates sent and accepted from its conversion rates,
 *            so every month's funnel narrows step by step.
 *   money    job costs (crew labor, materials, subcontractors, permits) at a
 *            ratio that leaves a net margin of roughly 8–20% after the overhead
 *            the company really carries: its office and sales payroll, trucks,
 *            fuel, rent, insurance, marketing and software. Costs run a little
 *            flatter than revenue across the seasons.
 *
 * The daily series spreads the months over their days with a weekday rhythm
 * (quiet weekends, nothing on holidays): the days of a month inside the
 * 30-day window add up to that month's value pro rata, so a period reads the
 * same whether it is counted by day or by month.
 *
 * Deterministic: draws come from streams named after the company and the
 * month or the day they describe, so a month or a day reads the same on every
 * reload (the month in progress grows with the clock).
 */
import { PLAN_BY_ID } from "@/data/plans";
import type { DailyMetric, JobCosts, Lead, LeadSource, ModuleId, MonthlyMetric, WorkspaceAnalytics } from "@/types";
import type { BusinessVolumes } from "./automations";
import type { TradeModule } from "./catalog";
import { label } from "./clock";
import type { GenContext } from "./context";
import { apportion, clamp } from "./rng";
import type { Team } from "./team";

const SOURCES: LeadSource[] = ["calculator", "google_ads", "website", "referral", "phone", "facebook", "repeat"];

type Range = readonly [min: number, max: number];

/** How a trade makes its money: what the whole business looks like per field person and per job. */
export interface TradeEconomics {
  /** Monthly revenue per field person, in an average month of the year. */
  perHead: Range;
  /** Average revenue per completed job, across everything the trade sells. */
  ticket: Range;
  /** New leads per completed job (repeat customers and plan members book without being a lead). */
  leadsPerJob: Range;
  /** Share of leads that get a site visit. */
  visitRate: Range;
  /** Share of site visits that end in an estimate. */
  quoteRate: Range;
  /** Share of sent estimates the customer accepts. */
  winRate: Range;
  /** Completed visits per completed job: a service call is one, a remodel a crew day after another. */
  visitsPerJob: Range;
  /** Work on a Saturday and on a Sunday, against a weekday. */
  weekend: readonly [saturday: number, sunday: number];
}

const SERVICE_PER_HEAD: Range = [22_000, 32_000];

export const TRADE_ECONOMICS: Record<ModuleId, TradeEconomics> = {
  hvac: {
    perHead: SERVICE_PER_HEAD,
    ticket: [850, 1_200],
    leadsPerJob: [1.15, 1.4],
    visitRate: [0.34, 0.42],
    quoteRate: [0.8, 0.9],
    winRate: [0.42, 0.52],
    visitsPerJob: [1.3, 1.6],
    weekend: [0.22, 0.08],
  },
  plumbing: {
    perHead: SERVICE_PER_HEAD,
    ticket: [520, 760],
    leadsPerJob: [1.1, 1.35],
    visitRate: [0.26, 0.34],
    quoteRate: [0.8, 0.9],
    winRate: [0.48, 0.58],
    visitsPerJob: [1.15, 1.35],
    weekend: [0.25, 0.1],
  },
  electrical: {
    perHead: SERVICE_PER_HEAD,
    ticket: [600, 880],
    leadsPerJob: [1.2, 1.45],
    visitRate: [0.34, 0.42],
    quoteRate: [0.82, 0.9],
    winRate: [0.45, 0.55],
    visitsPerJob: [1.3, 1.6],
    weekend: [0.14, 0.04],
  },
  roofing: {
    perHead: [35_000, 60_000],
    ticket: [4_500, 7_500],
    leadsPerJob: [3.4, 4.4],
    visitRate: [0.62, 0.72],
    quoteRate: [0.84, 0.92],
    winRate: [0.3, 0.38],
    visitsPerJob: [2, 3],
    weekend: [0.08, 0.02],
  },
  renovation: {
    perHead: [30_000, 45_000],
    ticket: [16_000, 24_000],
    leadsPerJob: [4.6, 5.8],
    visitRate: [0.52, 0.62],
    quoteRate: [0.78, 0.88],
    winRate: [0.3, 0.38],
    visitsPerJob: [6, 9],
    weekend: [0.06, 0.02],
  },
  landscaping: {
    perHead: [9_000, 14_000],
    ticket: [320, 600],
    leadsPerJob: [0.5, 0.7],
    visitRate: [0.4, 0.5],
    quoteRate: [0.8, 0.9],
    winRate: [0.45, 0.55],
    visitsPerJob: [1, 1.2],
    weekend: [0.3, 0.05],
  },
  pest_control: {
    perHead: [12_000, 18_000],
    ticket: [150, 260],
    leadsPerJob: [0.3, 0.45],
    visitRate: [0.3, 0.4],
    quoteRate: [0.8, 0.9],
    winRate: [0.55, 0.65],
    visitsPerJob: [1, 1.1],
    weekend: [0.2, 0.03],
  },
  cleaning: {
    perHead: [6_000, 9_000],
    ticket: [170, 280],
    leadsPerJob: [0.25, 0.4],
    visitRate: [0.4, 0.5],
    quoteRate: [0.85, 0.95],
    winRate: [0.5, 0.6],
    visitsPerJob: [1, 1.05],
    weekend: [0.35, 0.05],
  },
  garage_door: {
    perHead: [20_000, 30_000],
    ticket: [380, 650],
    leadsPerJob: [1.1, 1.3],
    visitRate: [0.3, 0.4],
    quoteRate: [0.8, 0.9],
    winRate: [0.5, 0.6],
    visitsPerJob: [1.1, 1.3],
    weekend: [0.25, 0.08],
  },
  painting: {
    perHead: [13_000, 20_000],
    ticket: [2_800, 4_800],
    leadsPerJob: [3, 4],
    visitRate: [0.6, 0.7],
    quoteRate: [0.85, 0.92],
    winRate: [0.32, 0.4],
    visitsPerJob: [4, 6],
    weekend: [0.1, 0.02],
  },
};

/** A bathroom-only remodeler sells smaller jobs than a whole-house one: remodels, conversions, vanity swaps. */
const BATHROOM_TICKET: Range = [11_000, 16_000];

/** A trade's economics as this company practices it (its service scope can narrow what it sells). */
export function economicsOf(trade: Pick<TradeModule, "id" | "categories">): TradeEconomics {
  const base = TRADE_ECONOMICS[trade.id];
  const bathroomsOnly = trade.id === "renovation" && trade.categories.length > 0 && trade.categories.every((c) => /bath/i.test(c.id));
  return bathroomsOnly ? { ...base, ticket: BATHROOM_TICKET } : base;
}

const middle = (range: Range): number => (range[0] + range[1]) / 2;
const within = (range: Range, at: number): number => range[0] + (range[1] - range[0]) * at;

/** What one field person of the trade completes in a typical month — the team's lifetime stats are built on it. */
export function monthlyWorkload(trade: Pick<TradeModule, "id" | "categories">): { jobs: number; visits: number } {
  const economics = economicsOf(trade);
  const jobs = middle(economics.perHead) / middle(economics.ticket);
  return { jobs, visits: jobs * middle(economics.visitsPerJob) };
}

/** A shop without technicians: the owner does the work, around selling and the books. */
const OWNER_FIELD_SHARE = 0.6;
/** Hours in a working month, and what payroll taxes and benefits add to a wage. */
const MONTH_HOURS = 173;
const BURDEN = 1.18;

/** What keeps the company running each month, before the season and growth. */
export interface Overhead {
  /** Office, dispatch and sales salaries with payroll taxes. */
  officePayroll: number;
  /** Google Ads, Meta, local listings, print. */
  marketing: number;
  /** Truck and van leases. */
  vehicles: number;
  /** Fuel for every truck on the road. */
  fuel: number;
  /** Shop and office lease. */
  rent: number;
  utilities: number;
  /** General liability and commercial auto. */
  liability: number;
  workersComp: number;
  /** The platform, GoHighLevel, accounting, email. */
  software: number;
  phones: number;
  /** Uniforms, office supplies, tools, truck upkeep, licenses and training. */
  sundries: number;
}

export type OverheadItem = keyof Overhead;

const sumOf = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);
export const overheadTotal = (overhead: Overhead): number => sumOf(Object.values(overhead));

/** The month the platform bills the company, when it bills it at all (not during a trial or once billing failed). */
export function platformFee(ctx: GenContext): number {
  const { company } = ctx;
  if (company.status === "trial" || company.status === "suspended" || company.status === "past_due") return 0;
  return company.mrr > 0 ? company.mrr : PLAN_BY_ID[company.plan].priceMonthly;
}

/** The overhead a company of this team and revenue level carries in an average month. */
function overheadFor(ctx: GenContext, team: Team, level: number, marketingShare: number): Overhead {
  const seats = team.members.length;
  const office = [...team.office, ...team.sales];
  const trucks = team.techs.length + team.sales.length;
  const field = team.techs.length;
  return {
    officePayroll: sumOf(office.map((member) => member.hourlyRate * MONTH_HOURS * BURDEN)),
    marketing: level * marketingShare,
    vehicles: trucks * 640,
    fuel: trucks * 490,
    rent: Math.max(450 + 150 * seats, level * 0.021),
    utilities: Math.max(70 + 10 * seats, level * 0.0026),
    liability: Math.max(240, level * 0.011) + trucks * 95,
    workersComp: level * 0.012,
    software: (seats >= 10 ? 297 : 97) + (seats >= 10 ? 120 : 65) + seats * 14.4 + platformFee(ctx),
    phones: seats * 38.5 + 24,
    sundries: seats * 30 + field * 260 + trucks * 70,
  };
}

/** One trade as this company runs it. */
interface TradeLine {
  trade: TradeModule;
  economics: TradeEconomics;
  /** Monthly revenue at this month's level, before the season. */
  level: number;
  ticket: number;
  leadsPerJob: number;
  visitRate: number;
  quoteRate: number;
  winRate: number;
  season: (monthIndex: number) => number;
}

/** How the job costs split, for the expense records: the trades' own cost mixes, weighted by revenue. */
export type CostMix = JobCosts;

export interface PlannedMonth {
  /** "2026-11" */
  key: string;
  start: number;
  /** Start of the next month. */
  end: number;
  /** Share of the month the row covers: 1, or the elapsed share for the month in progress. */
  covered: number;
  /** The analytics row — month to date for the month in progress. */
  metric: MonthlyMetric;
  /** The whole month's expenses (the forecast, for the month in progress). */
  fullExpenses: number;
  /** The whole month's job costs, and the overhead behind the rest of `fullExpenses`. */
  fullJobCosts: number;
  overhead: Overhead;
}

export interface BusinessPlan {
  /** The last 12 months, oldest first; the last is the month to date. */
  months: PlannedMonth[];
  /** The last 30 days, oldest first; today so far. */
  daily: DailyMetric[];
  /** The people the revenue level stands on: the technicians (part of the owner in a shop with none). */
  fieldHeads: number;
  /** Monthly revenue the company runs at this month, before the season. */
  level: number;
  /** Job costs ÷ revenue over a year. */
  jobCostRatio: number;
  /** How job costs split across labor, materials, subcontractors and permits. */
  costMix: CostMix;
  /** Revenue share per trade, over a year. */
  revenueShare: Partial<Record<ModuleId, number>>;
  generatedAt: string;
}

/** A weekday's activity against an average weekday, Sunday first. Saturdays and Sundays come from the trades. */
const WORK_WEEK = [0, 1.06, 1.02, 1, 0.98, 0.94, 0];
/** Leads keep coming in at the weekend (web forms, the calculator), just fewer. */
const LEAD_WEEK = [0.36, 1.16, 1.06, 1, 0.96, 0.86, 0.5];

type DailyKey = "leads" | "revenue" | "jobsCompleted";

/** Size the whole business behind a workspace at the clock's moment. */
export function planBusiness(ctx: GenContext, team: Team): BusinessPlan {
  const { clock, trades, metro, company } = ctx;
  const rng = ctx.rng("analytics/plan");
  const struggling = company.status === "past_due" || company.status === "suspended";
  const fieldHeads = team.techs.length > 0 ? team.techs.length : trades.length > 0 ? OWNER_FIELD_SHARE : 0;

  const lines: TradeLine[] = trades.map((trade) => {
    const economics = economicsOf(trade);
    const draw = rng.fork(trade.id);
    // A company in trouble with its bills is rarely the most productive one in town.
    const productivity = struggling ? draw.float(0.04, 0.24) : draw.float(0.12, 0.45);
    return {
      trade,
      economics,
      level: fieldHeads * trade.weight * within(economics.perHead, productivity),
      ticket: within(economics.ticket, draw.float(0.2, 0.8)),
      leadsPerJob: within(economics.leadsPerJob, draw.next()),
      visitRate: within(economics.visitRate, draw.next()),
      quoteRate: within(economics.quoteRate, draw.next()),
      winRate: within(economics.winRate, draw.next()),
      season: (monthIndex) => trade.profile.seasonality[metro.climate][monthIndex] ?? 1,
    };
  });
  const level = sumOf(lines.map((line) => line.level));
  const share = (line: TradeLine): number => (level > 0 ? line.level / level : 0);
  const growth = 1 + rng.float(0.004, 0.011);
  const overhead = overheadFor(ctx, team, level, rng.float(0.045, 0.065));
  const margin = struggling ? rng.float(0.08, 0.11) : rng.float(0.11, 0.17);
  // Job costs take what overhead and the margin leave; a trade's gross margin keeps them inside 48–66% of revenue.
  const jobCostRatio = level > 0 ? clamp(1 - margin - overheadTotal(overhead) / level, 0.48, 0.66) : 0;
  const costMix: CostMix = { labor: 0, materials: 0, subcontractors: 0, other: 0 };
  for (const line of lines) {
    for (const part of ["labor", "materials", "subcontractors", "other"] as const) costMix[part] += share(line) * line.trade.profile.costMix[part];
  }
  const weekend: [number, number] = [
    sumOf(lines.map((line) => share(line) * line.economics.weekend[0])),
    sumOf(lines.map((line) => share(line) * line.economics.weekend[1])),
  ];

  /* ── months ── */

  const nowMs = clock.nowMs;
  const todayStart = clock.at(0, 0);
  const todayShare = (nowMs - todayStart) / (clock.at(1, 0) - todayStart);
  const dayWeights = (offset: number, week: readonly number[], weekendShares: readonly [number, number]): number => {
    if (clock.isHoliday(offset)) return 0;
    const weekday = clock.weekday(offset);
    return weekday === 6 ? weekendShares[0] : weekday === 0 ? weekendShares[1] : week[weekday];
  };
  const workWeight = (offset: number): number => dayWeights(offset, WORK_WEEK, weekend);
  const leadWeight = (offset: number): number => dayWeights(offset, LEAD_WEEK, [LEAD_WEEK[6], LEAD_WEEK[0]]);

  const months: PlannedMonth[] = [];
  for (let offset = -11; offset <= 0; offset += 1) {
    const start = clock.monthStart(offset);
    const end = clock.monthStart(offset + 1);
    const key = label.monthKey(start);
    const monthIndex = new Date(start).getMonth();
    const draw = ctx.rng(`analytics/month/${key}`);
    const lift = growth ** offset;
    const luck = draw.float(0.965, 1.035);
    // The month in progress counts the share of it that has gone by — nothing yet if every day so far was a holiday.
    const firstDay = clock.dayOf(start);
    let worked = 0;
    if (offset === 0) for (let day = firstDay; day <= 0; day += 1) worked += workWeight(day);
    const covered = offset === 0 ? clamp((nowMs - start) / (end - start), 0, 1) : 1;
    const active = offset === 0 && worked <= 0 ? 0 : covered;

    const rows = lines.map((line) => {
      const season = line.season(monthIndex);
      const revenue = line.level * season * lift * luck * draw.float(0.98, 1.02);
      const jobs = revenue / (line.ticket * draw.float(0.96, 1.04));
      // Leads run about half a month ahead of the work they turn into.
      const ahead = (season + line.season((monthIndex + 1) % 12)) / 2 / season;
      const leads = jobs * line.leadsPerJob * ahead * draw.float(0.95, 1.05);
      const visits = leads * line.visitRate * draw.float(0.96, 1.04);
      const sent = visits * line.quoteRate * draw.float(0.97, 1.03);
      return { moduleId: line.trade.id, revenue, jobs, leads, visits, sent, won: sent * line.winRate * draw.float(0.94, 1.06) };
    });
    const total = (pick: (row: (typeof rows)[number]) => number): number => sumOf(rows.map(pick));

    const byModule = rows.map((row) => Math.round(row.revenue * active));
    const leads = Math.round(total((row) => row.leads) * active);
    const siteVisits = Math.min(leads, Math.round(total((row) => row.visits) * active));
    const estimatesSent = Math.min(siteVisits, Math.round(total((row) => row.sent) * active));
    const estimatesAccepted = Math.min(estimatesSent, Math.round(total((row) => row.won) * active));

    // Costs: most job costs follow the work, a tenth of them (the crew's guaranteed hours) do not; overhead
    // grows with the company and its marketing and fuel lean a little with the season.
    const fullRevenue = total((row) => row.revenue);
    const baseline = level * lift;
    const busy = baseline > 0 ? fullRevenue / baseline : 1;
    const fullJobCosts = jobCostRatio * (0.9 * fullRevenue + 0.1 * baseline);
    const monthOverhead: Overhead = { ...overhead };
    for (const item of Object.keys(monthOverhead) as OverheadItem[]) {
      // Subscriptions cost the same every month.
      if (item === "software") continue;
      const lean = item === "marketing" ? 0.25 : item === "fuel" ? 0.35 : 0;
      monthOverhead[item] = overhead[item] * lift * (1 + lean * (busy - 1)) * draw.float(0.97, 1.03);
    }
    const fullExpenses = fullJobCosts + overheadTotal(monthOverhead);

    months.push({
      key,
      start,
      end,
      covered,
      metric: {
        month: key,
        label: label.monthShort(start),
        leads,
        siteVisits,
        estimatesSent,
        estimatesAccepted,
        jobsCompleted: Math.round(total((row) => row.jobs) * active),
        revenue: sumOf(byModule),
        expenses: Math.round(fullExpenses * covered),
        revenueByModule: Object.fromEntries(rows.map((row, i) => [row.moduleId, byModule[i]])),
      },
      fullExpenses,
      fullJobCosts,
      overhead: monthOverhead,
    });
  }

  /* ── days: each month's share of the window, spread with the weekday rhythm ── */

  const windowStart = clock.at(-29, 0);
  const offsets = Array.from({ length: 30 }, (_, i) => i - 29);
  const starts = offsets.map((offset) => clock.at(offset, 0));
  const daily: DailyMetric[] = starts.map((day) => ({ date: label.dateKey(day), label: label.date(day), leads: 0, revenue: 0, jobsCompleted: 0 }));
  const noise = daily.map((day) => {
    const draw = ctx.rng(`analytics/day/${day.date}`);
    const jobs = draw.float(0.85, 1.15);
    return { jobsCompleted: jobs, revenue: jobs * draw.float(0.85, 1.18), leads: draw.float(0.8, 1.2) };
  });
  for (const month of months) {
    if (month.end <= windowStart) continue;
    const inWindow = offsets.flatMap((_, index) => (starts[index] >= month.start && starts[index] < month.end ? [index] : []));
    if (inWindow.length === 0) continue;
    const from = Math.max(month.start, windowStart);
    // The month in progress ends now; a finished month at its last day.
    const until = month.end > nowMs ? nowMs : month.end;
    const span = until - month.start;
    const part = span > 0 ? (until - from) / span : 0;
    for (const key of ["leads", "revenue", "jobsCompleted"] as const satisfies readonly DailyKey[]) {
      const weightOf = key === "leads" ? leadWeight : workWeight;
      const weights = inWindow.map((index) => weightOf(offsets[index]) * noise[index][key] * (offsets[index] === 0 ? todayShare : 1));
      const values = apportion(Math.round(month.metric[key] * part), weights);
      inWindow.forEach((index, i) => {
        daily[index][key] = values[i];
      });
    }
  }

  const revenueShare: Partial<Record<ModuleId, number>> = Object.fromEntries(lines.map((line) => [line.trade.id, share(line)]));
  return { months, daily, fieldHeads, level, jobCostRatio, costMix, revenueShare, generatedAt: clock.iso(nowMs) };
}

export interface AnalyticsInputs {
  plan: BusinessPlan;
  leads: Lead[];
}

/**
 * The business's last 30 days as the dashboard's period engine reads them (`totalsBetween` over the daily window):
 * leads and jobs completed day by day; site visits and estimates from each day's month, in the day's share of the
 * month's revenue.
 */
export function thirtyDayVolumes(analytics: Pick<WorkspaceAnalytics, "daily" | "monthly">): BusinessVolumes {
  const byMonth = new Map(analytics.monthly.map((metric) => [metric.month, metric]));
  const totals: BusinessVolumes = { leads: 0, siteVisits: 0, estimatesSent: 0, estimatesAccepted: 0, jobsCompleted: 0 };
  for (const day of analytics.daily) {
    totals.leads += day.leads;
    totals.jobsCompleted += day.jobsCompleted;
    const month = byMonth.get(day.date.slice(0, 7));
    if (!month || month.revenue <= 0) continue;
    const share = day.revenue / month.revenue;
    totals.siteVisits += month.siteVisits * share;
    totals.estimatesSent += month.estimatesSent * share;
    totals.estimatesAccepted += month.estimatesAccepted * share;
  }
  return {
    leads: totals.leads,
    siteVisits: Math.round(totals.siteVisits),
    estimatesSent: Math.round(totals.estimatesSent),
    estimatesAccepted: Math.round(totals.estimatesAccepted),
    jobsCompleted: totals.jobsCompleted,
  };
}

/** The analytics block of a workspace: the plan's series, plus where the leads on the board came from. */
export function buildAnalytics({ plan, leads }: AnalyticsInputs): WorkspaceAnalytics {
  return {
    generatedAt: plan.generatedAt,
    monthly: plan.months.map((month) => month.metric),
    daily: plan.daily,
    leadsBySource: SOURCES.map((source) => ({
      source,
      count: leads.filter((lead) => lead.source === source).length,
      won: leads.filter((lead) => lead.source === source && lead.stage === "won").length,
    })),
  };
}

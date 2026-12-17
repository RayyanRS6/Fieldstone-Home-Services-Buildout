/**
 * Totals for any reporting period — the dashboard's, Reports' and Finance's,
 * so every screen shows the same numbers. One source:
 *
 *   analytics  the whole business (every service call, replacement and
 *              remodel) up to the moment the series were produced,
 *              `analytics.generatedAt`:
 *                daily    the last 30 days, day by day: leads, revenue and
 *                         jobs completed.
 *                monthly  the last 12 months (the last one to date) for every
 *                         other metric — site visits, estimates, costs, revenue
 *                         by trade — and for any day before the daily window.
 *                         A month a period only partly covers counts pro rata:
 *                         by time before the daily window, by the days' share
 *                         of its revenue inside it (so a quiet Sunday carries
 *                         little of the month's visits and costs).
 *   live       on top, whatever happened after `generatedAt`: a lead added in
 *              the app, a site visit or job completed, an estimate sent or
 *              accepted, an expense logged. Each counts the moment it happens.
 *
 * The records (leads, jobs, expenses …) are the company's recent working set,
 * not its history: never sum them for a period total. To split a total — by
 * service, by expense category — apply the records' proportions to it.
 *
 * Pure: everything takes `now`, so it can be pinned in checks.
 */
import { subDays, subMonths, subQuarters, subYears } from "date-fns";
import { type DateRangePreset, type ResolvedDateRange, resolveDateRange } from "@/components/shared/date-range";
import type { DailyMetric, ModuleId, MonthlyMetric, WorkspaceData } from "@/types";

export interface PeriodTotals {
  leads: number;
  /** Completed site visits. */
  siteVisits: number;
  estimatesSent: number;
  estimatesAccepted: number;
  jobsCompleted: number;
  revenue: number;
  /** What the business spent — job costs and overhead: the analytics' expenses, plus expenses logged since. */
  costs: number;
  revenueByModule: Partial<Record<ModuleId, number>>;
}

interface CompletedJob {
  at: number;
  revenue: number;
  moduleId: ModuleId;
}

interface SpentExpense {
  at: number;
  amount: number;
}

interface MonthSpan {
  start: number;
  /** Start of the next month (exclusive). */
  end: number;
  /** Where the month's figures stop: its end, or `generatedAt` for the month in progress. */
  until: number;
  label: string;
  metric: MonthlyMetric;
}

interface DaySpan {
  start: number;
  /** The next midnight, or `generatedAt` for the day the series were produced. */
  until: number;
  metric: DailyMetric;
  month: MonthSpan | undefined;
}

export interface PeriodSource {
  now: number;
  /** When the analytics were produced: records after this moment count on top of them. */
  liveFrom: number;
  /** Nothing is known before the oldest analytics month. */
  coveredFrom: number;
  /** The first moment the daily series covers (`liveFrom` when there is none). */
  dailyFrom: number;
  months: MonthSpan[];
  days: DaySpan[];
  /** Record timestamps (all of them; only those after `liveFrom` count). */
  leads: number[];
  visits: number[];
  sent: number[];
  accepted: number[];
  jobs: CompletedJob[];
  expenses: SpentExpense[];
}

/** What the engine reads. Expenses are optional: without them, costs logged after `generatedAt` are not counted. */
export type PeriodRecords = Pick<WorkspaceData, "analytics" | "leads" | "appointments" | "estimates" | "jobs"> &
  Partial<Pick<WorkspaceData, "expenses">>;

function timesOf(values: Array<string | undefined>): number[] {
  return values.flatMap((value) => {
    const at = value ? Date.parse(value) : Number.NaN;
    return Number.isFinite(at) ? [at] : [];
  });
}

function monthSpan(metric: MonthlyMetric, liveFrom: number): MonthSpan | undefined {
  const [year, month] = metric.month.split("-").map(Number);
  if (!Number.isInteger(year) || !Number.isInteger(month)) return undefined;
  const start = new Date(year, month - 1, 1).getTime();
  const end = new Date(year, month, 1).getTime();
  return { start, end, until: Math.max(start, Math.min(end, liveFrom)), label: metric.label, metric };
}

function daySpan(metric: DailyMetric, liveFrom: number, months: readonly MonthSpan[]): DaySpan | undefined {
  const [year, month, date] = metric.date.split("-").map(Number);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(date)) return undefined;
  const start = new Date(year, month - 1, date).getTime();
  const until = Math.min(new Date(year, month - 1, date + 1).getTime(), liveFrom);
  if (until <= start) return undefined;
  return { start, until, metric, month: months.find((span) => span.start <= start && start < span.end) };
}

/** Index the workspace once per change; every period is then a cheap scan. */
export function buildPeriodSource(ws: PeriodRecords, now: Date): PeriodSource {
  const nowMs = now.getTime();
  const generated = Date.parse(ws.analytics.generatedAt);
  const liveFrom = Number.isFinite(generated) ? Math.min(generated, nowMs) : nowMs;
  const months = ws.analytics.monthly.flatMap((metric) => monthSpan(metric, liveFrom) ?? []);
  const series = ws.analytics.daily
    .flatMap((metric) => daySpan(metric, liveFrom, months) ?? [])
    .toSorted((a, b) => a.start - b.start);
  // A month whose only days in the window carry nothing (the window opening on a holiday) still owes them its share:
  // those days are left to the monthly series, like the days before the window.
  let first = 0;
  while (first < series.length) {
    const { month } = series[first];
    let end = first;
    while (end < series.length && series[end].month === month) end += 1;
    const carried = series.slice(first, end).reduce((sum, day) => sum + day.metric.leads + day.metric.revenue + day.metric.jobsCompleted, 0);
    const owed = month ? month.metric.leads + month.metric.revenue + month.metric.jobsCompleted : 0;
    if (carried > 0 || owed === 0) break;
    first = end;
  }
  const days = series.slice(first);
  const dailyFrom = days[0]?.start ?? liveFrom;
  return {
    now: nowMs,
    liveFrom,
    coveredFrom: months.reduce((earliest, month) => Math.min(earliest, month.start), dailyFrom),
    dailyFrom,
    months,
    days,
    leads: timesOf(ws.leads.map((lead) => lead.createdAt)),
    visits: timesOf(
      ws.appointments
        .filter((appointment) => appointment.type === "site_visit" && appointment.status === "completed")
        .map((appointment) => appointment.outcome?.completedAt ?? appointment.start),
    ),
    sent: timesOf(ws.estimates.map((estimate) => estimate.sentAt)),
    accepted: timesOf(
      ws.estimates.filter((estimate) => estimate.status === "accepted").map((estimate) => estimate.decidedAt),
    ),
    jobs: ws.jobs.flatMap((job) => {
      const at = job.completedAt ? Date.parse(job.completedAt) : Number.NaN;
      if (!Number.isFinite(at) || job.status === "cancelled") return [];
      return [{ at, revenue: job.revenue, moduleId: job.moduleId }];
    }),
    expenses: (ws.expenses ?? []).flatMap((expense) => {
      const at = Date.parse(expense.date);
      return Number.isFinite(at) && expense.status !== "rejected" ? [{ at, amount: expense.amount }] : [];
    }),
  };
}

export function emptyTotals(): PeriodTotals {
  return {
    leads: 0,
    siteVisits: 0,
    estimatesSent: 0,
    estimatesAccepted: 0,
    jobsCompleted: 0,
    revenue: 0,
    costs: 0,
    revenueByModule: {},
  };
}

function addToModule(totals: PeriodTotals, moduleId: ModuleId, amount: number): void {
  totals.revenueByModule[moduleId] = (totals.revenueByModule[moduleId] ?? 0) + amount;
}

/** Revenue split the way the month split it. */
function addInMix(totals: PeriodTotals, metric: MonthlyMetric, revenue: number): void {
  if (metric.revenue <= 0 || revenue === 0) return;
  for (const [moduleId, amount] of Object.entries(metric.revenueByModule) as Array<[ModuleId, number]>) {
    addToModule(totals, moduleId, (revenue * amount) / metric.revenue);
  }
}

/** Whether the data reaches back to `start`; a period that does not cannot be compared against. */
export function isCovered(source: PeriodSource, start: Date): boolean {
  return start.getTime() >= source.coveredFrom;
}

/** Totals between two instants, both inclusive. */
export function totalsBetween(source: PeriodSource, start: Date, end: Date): PeriodTotals {
  const totals = emptyTotals();
  const from = start.getTime();
  const to = Math.min(end.getTime(), source.now);
  if (to < from) return totals;

  // The analytics, up to the moment they were produced (half-open spans).
  const seriesEnd = Math.min(to + 1, source.liveFrom);
  if (from < seriesEnd) {
    // Inside the daily window: leads, revenue and jobs day by day. The day's month lends it the rest pro rata to the
    // day's share of the month's revenue — a quiet Sunday carries little of the month's visits and costs, a holiday
    // none, and a day's margin is its month's. (A month with no revenue yet spreads them by time instead.)
    for (const day of source.days) {
      const overlap = Math.min(day.until, seriesEnd) - Math.max(day.start, from);
      if (overlap <= 0) continue;
      const share = overlap / (day.until - day.start);
      const revenue = day.metric.revenue * share;
      totals.leads += day.metric.leads * share;
      totals.jobsCompleted += day.metric.jobsCompleted * share;
      totals.revenue += revenue;
      const { month } = day;
      if (!month || month.until <= month.start) continue;
      const { metric } = month;
      const monthShare = metric.revenue > 0 ? revenue / metric.revenue : overlap / (month.until - month.start);
      totals.siteVisits += metric.siteVisits * monthShare;
      totals.estimatesSent += metric.estimatesSent * monthShare;
      totals.estimatesAccepted += metric.estimatesAccepted * monthShare;
      totals.costs += metric.expenses * monthShare;
      addInMix(totals, metric, revenue);
    }
    // Before the daily window: the months, pro rata.
    const monthlyEnd = Math.min(seriesEnd, source.dailyFrom);
    for (const month of source.months) {
      const overlap = Math.min(month.until, monthlyEnd) - Math.max(month.start, from);
      if (overlap <= 0) continue;
      const share = overlap / (month.until - month.start);
      const { metric } = month;
      totals.leads += metric.leads * share;
      totals.siteVisits += metric.siteVisits * share;
      totals.estimatesSent += metric.estimatesSent * share;
      totals.estimatesAccepted += metric.estimatesAccepted * share;
      totals.jobsCompleted += metric.jobsCompleted * share;
      totals.revenue += metric.revenue * share;
      totals.costs += metric.expenses * share;
      for (const [moduleId, amount] of Object.entries(metric.revenueByModule) as Array<[ModuleId, number]>) {
        addToModule(totals, moduleId, amount * share);
      }
    }
  }

  // Live: what happened in the app since the analytics were produced.
  if (to > source.liveFrom) {
    const live = (at: number): boolean => at > source.liveFrom && at >= from && at <= to;
    totals.leads += source.leads.filter(live).length;
    totals.siteVisits += source.visits.filter(live).length;
    totals.estimatesSent += source.sent.filter(live).length;
    totals.estimatesAccepted += source.accepted.filter(live).length;
    for (const job of source.jobs) {
      if (!live(job.at)) continue;
      totals.jobsCompleted += 1;
      totals.revenue += job.revenue;
      addToModule(totals, job.moduleId, job.revenue);
    }
    for (const expense of source.expenses) if (live(expense.at)) totals.costs += expense.amount;
  }

  return totals;
}

const STEP_BACK: Record<DateRangePreset, (date: Date, steps: number) => Date> = {
  today: (date, steps) => subDays(date, steps),
  "7d": (date, steps) => subDays(date, 7 * steps),
  "30d": (date, steps) => subDays(date, 30 * steps),
  month: (date, steps) => subMonths(date, steps),
  quarter: (date, steps) => subQuarters(date, steps),
  year: (date, steps) => subYears(date, steps),
};

/** Presets a day-by-day series must back: before it, every day of a month reads as that month's average. */
const DAY_LEVEL: ReadonlySet<DateRangePreset> = new Set(["today", "7d"]);

/**
 * The same period repeated back in time, oldest first and ending with the
 * current one — the points of a KPI's sparkline. Stops where the data does;
 * days and weeks stop where the daily series does, since weeks read from the
 * monthly series would draw a flat run of identical points.
 */
export function trailingRanges(
  source: PeriodSource,
  preset: DateRangePreset,
  now: Date,
  count: number,
): ResolvedDateRange[] {
  const ranges: ResolvedDateRange[] = [];
  const floor = DAY_LEVEL.has(preset) ? source.dailyFrom : Number.NEGATIVE_INFINITY;
  for (let steps = 0; steps < count; steps += 1) {
    const range = resolveDateRange(preset, STEP_BACK[preset](now, steps));
    if (!isCovered(source, range.start) || range.start.getTime() < floor) break;
    ranges.unshift(range);
  }
  return ranges;
}

export interface MonthTotals extends PeriodTotals {
  /** "Jul" */
  label: string;
  /** "2026-07" */
  month: string;
}

/** One row per analytics month (the last is the month to date, live activity included). */
export function monthlyTotals(source: PeriodSource): MonthTotals[] {
  return source.months.map((month) => ({
    ...totalsBetween(source, new Date(month.start), new Date(Math.min(month.end - 1, source.now))),
    label: month.label,
    month: month.metric.month,
  }));
}

/** part ÷ whole, or 0 when there is nothing to divide by. */
export function ratio(part: number, whole: number): number {
  return whole > 0 ? part / whole : 0;
}

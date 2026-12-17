/**
 * What every report reads: the period totals from the dashboard's period
 * engine (so Reports, Dashboard and Finance agree) and the records in view.
 *
 * Narrowed to one industry, revenue is exact (the analytics split it by
 * trade); counts and costs are not split in the analytics, so the records lend
 * their proportions: the industry's share of the leads, site visits, estimates
 * and completed jobs on record, and its share of revenue for costs.
 *
 * Pure: everything takes `now`, so it can be pinned in checks.
 */
import { type DateRangePreset, type ResolvedDateRange, resolveDateRange } from "@/components/shared/date-range";
import {
  buildPeriodSource,
  isCovered,
  type MonthTotals,
  monthlyTotals,
  type PeriodSource,
  type PeriodTotals,
  totalsBetween,
  trailingRanges,
} from "@/features/dashboard/period";
import type {
  Appointment,
  Customer,
  Estimate,
  Expense,
  IndustryModule,
  Job,
  Lead,
  ModuleId,
  TeamMember,
  WorkspaceData,
} from "@/types";

/** "all", or the one industry the report is narrowed to. */
export type IndustryFilter = ModuleId | "all";

/** Points in each KPI sparkline. */
const TREND_POINTS = 8;

export interface ReportScope {
  now: number;
  preset: DateRangePreset;
  range: ResolvedDateRange;
  source: PeriodSource;
  /** Every industry the company has activated. */
  modules: IndustryModule[];
  /** The industry the report is narrowed to. */
  focus: IndustryModule | undefined;
  /** The industries in view: the focus alone, or all of them. */
  inView: IndustryModule[];
  current: PeriodTotals;
  /** Absent when the data does not reach back to the comparison period. */
  previous: PeriodTotals | undefined;
  /** The period repeated back in time, oldest first, ending with `current`. */
  trend: PeriodTotals[];
  /** The last 12 months, the last one to date. */
  months: MonthTotals[];
  /* The recent working set, narrowed to the industries in view. */
  leads: Lead[];
  appointments: Appointment[];
  estimates: Estimate[];
  jobs: Job[];
  /** Everyone; technicians outside the focus are dropped where the team is listed. */
  team: TeamMember[];
  customers: Customer[];
  /** Overhead is shared by every industry, so expenses are never narrowed. */
  expenses: Expense[];
  /** The company's working day, e.g. 7 to 18. */
  businessHours: { start: number; end: number };
}

interface Shares {
  leads: number;
  siteVisits: number;
  estimatesSent: number;
  estimatesAccepted: number;
  jobsCompleted: number;
}

type Sample = readonly { moduleId: ModuleId }[];

/**
 * The industry's share of the first sample it shows up in. The records are a
 * small working set: an industry with revenue can still have no accepted
 * estimate on record, and then the estimates it was sent stand in.
 */
function shareIn(samples: readonly Sample[], moduleId: ModuleId): number {
  for (const sample of samples) {
    const share = sample.length > 0 ? sample.filter((record) => record.moduleId === moduleId).length / sample.length : 0;
    if (share > 0) return share;
  }
  return 0;
}

function isCompleted(job: Job): boolean {
  return Boolean(job.completedAt) && job.status !== "cancelled";
}

/** An industry's share of each kind of record, narrowest sample first. */
function sharesFor(ws: ReportSource, moduleId: ModuleId): Shares {
  const visits = ws.appointments.filter((appointment) => appointment.type === "site_visit");
  const sent = ws.estimates.filter((estimate) => estimate.sentAt);
  return {
    leads: shareIn([ws.leads, ws.jobs], moduleId),
    siteVisits: shareIn([visits.filter((visit) => visit.status === "completed"), visits, ws.leads], moduleId),
    estimatesSent: shareIn([sent, ws.estimates, ws.leads], moduleId),
    estimatesAccepted: shareIn([sent.filter((estimate) => estimate.status === "accepted"), sent, ws.leads], moduleId),
    jobsCompleted: shareIn([ws.jobs.filter(isCompleted), ws.jobs, ws.leads], moduleId),
  };
}

/** A period's totals for one industry. */
function narrowed<T extends PeriodTotals>(totals: T, moduleId: ModuleId, shares: Shares): T {
  const revenue = totals.revenueByModule[moduleId] ?? 0;
  const revenueShare = totals.revenue > 0 ? revenue / totals.revenue : shares.jobsCompleted;
  return {
    ...totals,
    leads: totals.leads * shares.leads,
    siteVisits: totals.siteVisits * shares.siteVisits,
    estimatesSent: totals.estimatesSent * shares.estimatesSent,
    estimatesAccepted: totals.estimatesAccepted * shares.estimatesAccepted,
    jobsCompleted: totals.jobsCompleted * shares.jobsCompleted,
    revenue,
    costs: totals.costs * revenueShare,
    revenueByModule: { [moduleId]: revenue },
  };
}

export type ReportSource = Pick<
  WorkspaceData,
  "analytics" | "leads" | "appointments" | "estimates" | "jobs" | "expenses" | "team" | "customers" | "settings"
>;

export interface ScopeInput {
  ws: ReportSource;
  modules: IndustryModule[];
  preset: DateRangePreset;
  filter: IndustryFilter;
  now: Date;
}

export function buildReportScope({ ws, modules, preset, filter, now }: ScopeInput): ReportScope {
  const source = buildPeriodSource(ws, now);
  const range = resolveDateRange(preset, now);
  const focus = modules.length > 1 ? modules.find((module) => module.id === filter) : undefined;
  const shares = focus ? sharesFor(ws, focus.id) : undefined;
  const view = <T extends PeriodTotals>(totals: T): T => (focus && shares ? narrowed(totals, focus.id, shares) : totals);
  const inFocus = <T extends { moduleId: ModuleId }>(records: readonly T[]): T[] =>
    focus ? records.filter((record) => record.moduleId === focus.id) : [...records];

  return {
    now: now.getTime(),
    preset,
    range,
    source,
    modules,
    focus,
    inView: focus ? [focus] : modules,
    current: view(totalsBetween(source, range.start, range.end)),
    previous: isCovered(source, range.previousStart)
      ? view(totalsBetween(source, range.previousStart, range.previousEnd))
      : undefined,
    trend: trailingRanges(source, preset, now, TREND_POINTS).map((r) => view(totalsBetween(source, r.start, r.end))),
    months: monthlyTotals(source).map(view),
    leads: inFocus(ws.leads),
    appointments: inFocus(ws.appointments),
    estimates: inFocus(ws.estimates),
    jobs: inFocus(ws.jobs),
    team: ws.team,
    customers: ws.customers,
    expenses: ws.expenses,
    businessHours: ws.settings.businessHours,
  };
}

/** Completed (or invoiced) work on record. */
export function completedJobs(jobs: readonly Job[]): Job[] {
  return jobs.filter(isCompleted);
}

/** Technicians in view: those skilled in the focus industry, or all of them. */
export function techniciansInView(scope: Pick<ReportScope, "team" | "focus">): TeamMember[] {
  const { team, focus } = scope;
  return team.filter((member) => member.role === "technician" && (!focus || member.skills.includes(focus.id)));
}

/** Finished months only: a month a few days old would end every line in a cliff. */
export function finishedMonths(months: readonly MonthTotals[]): MonthTotals[] {
  return months.slice(0, -1);
}

/** Counts from pro-rated history can carry fractions; print whole numbers. */
export function whole(value: number): number {
  return Math.round(value);
}

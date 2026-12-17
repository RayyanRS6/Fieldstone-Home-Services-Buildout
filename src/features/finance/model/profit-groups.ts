/**
 * "Profit by industry": the rows of Reports' "Performance by …" table, with
 * what they cost and kept.
 *
 *   several trades            by trade
 *   one trade, many services  by service category
 *   one service (Luxe)        by job type of that service
 *
 * Revenue per row is Reports' own split (`serviceSplit`): exact per trade from
 * the period engine, and per service or job type the completed jobs on record
 * lend their proportions to the period's revenue — the same numbers as
 * Reports' table, its revenue mix and the dashboard's revenue by service.
 *
 * Costs come from the period engine too (every expense, overhead included),
 * shared out additively:
 *   - each row first carries its own jobs' costs: revenue × its job-cost ratio
 *     (1 − Reports' job margin, over the completed jobs on record), shrunk
 *     towards the revenue-weighted average by SHRINK virtual jobs so a handful
 *     of jobs can't swing it;
 *   - the rest (overhead, and whatever the period's expensed job costs differ
 *     by) is shared by revenue.
 * So the rows add up to the engine's revenue and costs, and each row's net
 * margin is its own job margin less one common share.
 *
 * A split needs two rows to say anything: with fewer in the period, the
 * window widens to everything on record (the last 12 months) and says so.
 */
import { type PeriodSource, type PeriodTotals, totalsBetween } from "@/features/dashboard/period";
import {
  naturalDimension,
  type ServiceRow,
  type ServiceSplit,
  type SplitDimension,
  serviceSplit,
} from "@/features/reports/metrics/financial";
import type { Catalog } from "@/lib/catalog";
import type { IndustryModule, Job, ModuleId } from "@/types";

export type ProfitDimension = "trade" | "service" | "jobType";

/** What the groups cover: the chosen period, or the last 12 months. */
export type ProfitWindow = "period" | "year";

export interface ProfitGroup {
  key: string;
  label: string;
  moduleId?: ModuleId;
  revenue: number;
  costs: number;
  profit: number;
  /** Undefined for a group without revenue. */
  margin: number | undefined;
}

export interface ProfitGroups {
  dimension: ProfitDimension;
  window: ProfitWindow;
  /** Most revenue first. */
  groups: ProfitGroup[];
  revenue: number;
  costs: number;
  /** The single service when the split is by job type. */
  serviceName?: string;
}

export interface ProfitGroupsInput {
  modules: readonly IndustryModule[];
  catalog: Catalog;
  jobs: readonly Job[];
  source: PeriodSource;
  range: { start: Date; end: Date };
}

const MAX_GROUPS = 6;
const OTHER_KEY = "other";
/** Virtual jobs at the average job-cost ratio added to each row's own, so a thin sample leans on the average. */
const SHRINK = 5;

const DIMENSION: Record<SplitDimension, ProfitDimension> = {
  industry: "trade",
  service: "service",
  jobType: "jobType",
};

function sumOf(values: Iterable<number>): number {
  let sum = 0;
  for (const value of values) sum += value;
  return sum;
}

/** Reports' "Other work" rows (`hvac:other`) — work outside the named services or job types. */
function isOther(key: string): boolean {
  return key === OTHER_KEY || key.endsWith(`:${OTHER_KEY}`);
}

function group(key: string, label: string, revenue: number, costs: number, moduleId?: ModuleId): ProfitGroup {
  return {
    key,
    label,
    ...(moduleId ? { moduleId } : {}),
    revenue,
    costs,
    profit: revenue - costs,
    margin: revenue > 0 ? (revenue - costs) / revenue : undefined,
  };
}

/** Each row's own job-cost ratio, shrunk towards the revenue-weighted average of the rows that have one. */
function costRatios(rows: readonly ServiceRow[]): number[] {
  const known = rows.filter((row) => row.jobMargin !== undefined);
  const knownRevenue = sumOf(known.map((row) => row.revenue));
  const average =
    knownRevenue > 0 ? sumOf(known.map((row) => row.revenue * (1 - (row.jobMargin ?? 0)))) / knownRevenue : 0;
  return rows.map((row) =>
    row.jobMargin === undefined
      ? average
      : (row.jobs * (1 - row.jobMargin) + SHRINK * average) / (row.jobs + SHRINK),
  );
}

function buildGroups(
  split: ServiceSplit,
  totals: PeriodTotals,
): ProfitGroup[] {
  const rows = split.rows.filter((row) => row.revenue > 0);
  const revenue = sumOf(rows.map((row) => row.revenue));
  const ratios = costRatios(rows);
  const direct = rows.map((row, index) => row.revenue * ratios[index]);
  // Overhead, and whatever the period's costs differ from the jobs' own by, shared by revenue.
  const rest = totals.costs - sumOf(direct);

  const groups = rows.map((row, index) =>
    group(
      row.key,
      row.label,
      row.revenue,
      direct[index] + (revenue > 0 ? (rest * row.revenue) / revenue : 0),
      split.dimension === "industry" ? row.moduleId : undefined,
    ),
  );
  return foldTail(groups.toSorted((a, b) => b.revenue - a.revenue || a.label.localeCompare(b.label)));
}

/** Keeps the largest groups and the other work last, folding the tail into one "Other" row. */
function foldTail(groups: ProfitGroup[]): ProfitGroup[] {
  const named = groups.filter((entry) => !isOther(entry.key));
  const others = groups.filter((entry) => isOther(entry.key));
  const room = others.length > 0 || named.length > MAX_GROUPS ? MAX_GROUPS - 1 : MAX_GROUPS;
  const tail = named.slice(room);
  // Nothing to fold: Reports' own "Other work" row keeps its label.
  if (tail.length === 0) return [...named, ...others];
  const rest = [...tail, ...others];
  return [
    ...named.slice(0, room),
    group(
      OTHER_KEY,
      "Other",
      sumOf(rest.map((entry) => entry.revenue)),
      sumOf(rest.map((entry) => entry.costs)),
    ),
  ];
}

function result(split: ServiceSplit, window: ProfitWindow, groups: ProfitGroup[]): ProfitGroups {
  return {
    dimension: DIMENSION[split.dimension],
    window,
    groups,
    revenue: sumOf(groups.map((entry) => entry.revenue)),
    costs: sumOf(groups.map((entry) => entry.costs)),
    serviceName: split.serviceName,
  };
}

export function selectProfitGroups({ modules, catalog, jobs, source, range }: ProfitGroupsInput): ProfitGroups {
  const dimension = naturalDimension(modules, catalog);
  const splitOf = (totals: PeriodTotals): ServiceSplit => serviceSplit(dimension, modules, catalog, jobs, totals);

  const periodTotals = totalsBetween(source, range.start, range.end);
  const periodSplit = splitOf(periodTotals);
  const period = buildGroups(periodSplit, periodTotals);
  if (period.length >= 2) return result(periodSplit, "period", period);

  const yearTotals = totalsBetween(source, new Date(source.coveredFrom), new Date(source.now));
  const yearSplit = splitOf(yearTotals);
  const year = buildGroups(yearSplit, yearTotals);
  return year.length > period.length ? result(yearSplit, "year", year) : result(periodSplit, "period", period);
}

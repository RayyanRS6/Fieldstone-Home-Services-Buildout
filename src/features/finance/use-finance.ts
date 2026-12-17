/**
 * Finance's read hooks. Every number on the page is derived here — or in the
 * pure `model/*` modules they call — from `useWorkspace()`, and every period
 * total from the dashboard period engine, so Finance, the dashboard and
 * Reports always agree.
 */
import { useMemo } from "react";
import { type DateRangePreset, type ResolvedDateRange, resolveDateRange } from "@/components/shared/date-range";
import { useNow } from "@/components/shell/sync-clock";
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
import { type Lookups, useCatalog, useEnabledModules, useLookups, useWorkspace, useWorkspaceSlice } from "@/store";
import type { Expense, Job } from "@/types";
import { expensesBetween } from "./model/expenses";
import { type JobFinancials, jobFinancials, jobsInPeriod, type RankedJobs, rankJobs } from "./model/job-financials";
import { type ProfitGroups, selectProfitGroups } from "./model/profit-groups";
import { type SpendBreakdown, spendBreakdown } from "./model/spend";

/** Points in each KPI sparkline. */
const TREND_POINTS = 8;

export interface FinancePeriod {
  preset: DateRangePreset;
  range: ResolvedDateRange;
  current: PeriodTotals;
  /** The comparison period — absent when the data does not reach back that far. */
  previous: PeriodTotals | undefined;
  /** The same period repeated back in time, oldest first, ending with `current`. */
  trend: PeriodTotals[];
  /** The last 12 months, the current one to date. */
  months: MonthTotals[];
  source: PeriodSource;
}

export function useFinancePeriod(preset: DateRangePreset): FinancePeriod {
  const ws = useWorkspace();
  // A minute tick keeps "today" honest on a page left open; the clock is read fresh on every recompute
  // so an expense logged a moment ago — newer than the last tick — still falls inside the period.
  const tick = useNow(60_000);
  return useMemo(() => {
    const now = new Date(Math.max(tick, Date.now()));
    // The whole workspace goes in: the engine decides which records it reads.
    const source = buildPeriodSource(ws, now);
    const range = resolveDateRange(preset, now);
    return {
      preset,
      range,
      current: totalsBetween(source, range.start, range.end),
      previous: isCovered(source, range.previousStart)
        ? totalsBetween(source, range.previousStart, range.previousEnd)
        : undefined,
      trend: trailingRanges(source, preset, now, TREND_POINTS).map((r) => totalsBetween(source, r.start, r.end)),
      months: monthlyTotals(source),
      source,
    };
  }, [ws, preset, tick]);
}

/** Expenses logged inside the period, newest first (the order the store keeps them in). */
export function usePeriodExpenses(period: FinancePeriod): Expense[] {
  const expenses = useWorkspaceSlice("expenses");
  const { start, end } = period.range;
  return useMemo(() => expensesBetween(expenses, start, end), [expenses, start, end]);
}

const withCustomer = (lookups: Lookups, job: Job): JobFinancials =>
  jobFinancials(job, lookups.customer(job.customerId)?.name ?? "Unknown customer");

/** The period's jobs with their money worked out. */
export function useJobBook(period: FinancePeriod): JobFinancials[] {
  const jobs = useWorkspaceSlice("jobs");
  const lookups = useLookups();
  const { start, end } = period.range;
  return useMemo(
    () => jobsInPeriod(jobs, start, end).map((job) => withCustomer(lookups, job)),
    [jobs, lookups, start, end],
  );
}

export interface RankedJobsView extends RankedJobs {
  /** The period's finished jobs, or — when it has fewer than two — every finished job on record. */
  window: "period" | "all";
}

export function useRankedJobs(period: FinancePeriod, size: number): RankedJobsView {
  const book = useJobBook(period);
  const jobs = useWorkspaceSlice("jobs");
  const lookups = useLookups();
  return useMemo(() => {
    const inPeriod = rankJobs(book, size);
    if (inPeriod.total >= 2) return { ...inPeriod, window: "period" };
    const everything = rankJobs(
      jobs.filter((job) => job.status !== "cancelled").map((job) => withCustomer(lookups, job)),
      size,
    );
    return everything.total > inPeriod.total ? { ...everything, window: "all" } : { ...inPeriod, window: "period" };
  }, [book, jobs, lookups, size]);
}

export function useSpendBreakdown(period: FinancePeriod): SpendBreakdown {
  const expenses = useWorkspaceSlice("expenses");
  const { range, current } = period;
  return useMemo(() => spendBreakdown(expenses, range, current.costs), [expenses, range, current.costs]);
}

export function useProfitGroups(period: FinancePeriod): ProfitGroups {
  const modules = useEnabledModules();
  const catalog = useCatalog();
  const jobs = useWorkspaceSlice("jobs");
  const { source, range } = period;
  return useMemo(
    () => selectProfitGroups({ modules, catalog, jobs, source, range }),
    [modules, catalog, jobs, source, range],
  );
}

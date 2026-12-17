/**
 * Every number on the Reports page is derived here — memoised on the report
 * scope (itself memoised on the store slices it reads) — from the pure
 * selectors in ./metrics and the dashboard's period engine.
 */
import { useMemo } from "react";
import type { FunnelStep } from "@/components/charts";
import type { DateRangePreset } from "@/components/shared/date-range";
import { useNow } from "@/components/shell/sync-clock";
import type { Catalog } from "@/lib/catalog";
import { useCatalog, useEnabledModules, useLookups, useWorkspaceSlice } from "@/store";
import type { Job, TeamMember } from "@/types";
import {
  type ExpenseSplit,
  expenseSplit,
  type MixSlice,
  type MoneyMonth,
  mixSlices,
  moneyMonths,
  naturalDimension,
  type ServiceSplit,
  type SplitDimension,
  serviceSplit,
  type TopCustomers,
  topCustomers,
} from "./metrics/financial";
import { type Insight, selectInsights } from "./metrics/insights";
import {
  type AppointmentWeek,
  appointmentWeeks,
  type BusyGrid,
  busyGrid,
  type DurationRow,
  jobDurations,
  type Reliability,
  reliability,
  type VolumeMonth,
  volumeMonths,
} from "./metrics/operations";
import { funnelSteps, type MonthlyPicture, monthlyPicture } from "./metrics/overview";
import {
  type EstimateMonth,
  type EstimateValues,
  estimateMonths,
  estimateValues,
  type LostReason,
  leadsBySource,
  lostReasons,
  type Opportunity,
  openOpportunities,
  type RateMonth,
  rateMonths,
  type SourceRow,
  type StageAge,
  salesCycle,
  timeInStage,
} from "./metrics/sales";
import { rankTechnicians, type SellerRow, sellerRows, type UtilizationRow, utilizationRows } from "./metrics/team";
import { buildReportScope, type IndustryFilter, type ReportScope, techniciansInView } from "./scope";

export function useReportScope(preset: DateRangePreset, filter: IndustryFilter): ReportScope {
  const analytics = useWorkspaceSlice("analytics");
  const leads = useWorkspaceSlice("leads");
  const appointments = useWorkspaceSlice("appointments");
  const estimates = useWorkspaceSlice("estimates");
  const jobs = useWorkspaceSlice("jobs");
  const expenses = useWorkspaceSlice("expenses");
  const team = useWorkspaceSlice("team");
  const customers = useWorkspaceSlice("customers");
  const settings = useWorkspaceSlice("settings");
  const modules = useEnabledModules();
  // A minute tick keeps "today" honest on a page left open; the clock is read fresh on every recompute,
  // so a lead created a moment ago is newer than the last tick and still counts.
  const tick = useNow(60_000);
  return useMemo(
    () =>
      buildReportScope({
        ws: { analytics, leads, appointments, estimates, jobs, expenses, team, customers, settings },
        modules,
        preset,
        filter,
        now: new Date(Math.max(tick, Date.now())),
      }),
    [analytics, leads, appointments, estimates, jobs, expenses, team, customers, settings, modules, preset, filter, tick],
  );
}

/* ── Overview ──────────────────────────────────────────────────────────── */

export interface OverviewReport {
  picture: MonthlyPicture;
  funnel: FunnelStep[];
  insights: Insight[];
}

export function useOverviewReport(scope: ReportScope): OverviewReport {
  const catalog = useCatalog();
  const lookups = useLookups();
  return useMemo(() => {
    const split = serviceSplit(naturalDimension(scope.inView, catalog), scope.inView, catalog, scope.jobs, scope.current);
    return {
      picture: monthlyPicture(scope.months),
      funnel: funnelSteps(scope.current),
      insights: selectInsights(scope, split, lookups.estimate),
    };
  }, [scope, catalog, lookups]);
}

/* ── Sales ─────────────────────────────────────────────────────────────── */

export interface SalesReport {
  sources: SourceRow[];
  rates: RateMonth[];
  stages: StageAge[];
  cycle: { days: number; won: number } | undefined;
  estimates: EstimateMonth[];
  values: EstimateValues;
  lost: LostReason[];
  opportunities: Opportunity[];
}

export function useSalesReport(scope: ReportScope): SalesReport {
  return useMemo(
    () => ({
      sources: leadsBySource(scope.leads),
      rates: rateMonths(scope.months),
      stages: timeInStage(scope.leads, scope.now),
      cycle: salesCycle(scope.leads),
      estimates: estimateMonths(scope.months),
      values: estimateValues(scope.estimates),
      lost: lostReasons(scope.leads),
      opportunities: openOpportunities(scope.leads, scope.now),
    }),
    [scope],
  );
}

/* ── Operations ────────────────────────────────────────────────────────── */


export interface OperationsReport {
  weeks: AppointmentWeek[];
  reliability: Reliability;
  volume: VolumeMonth[];
  durations: DurationRow[];
  /** What the durations are grouped by — the same rule as the revenue split. */
  durationDimension: SplitDimension;
  busy: BusyGrid;
}

/** Groups a job by industry, service or job type — whichever says the most for what is in view. */
function durationGroups(
  scope: ReportScope,
  catalog: Catalog,
): { dimension: SplitDimension; groupOf: (job: Job) => { key: string; label: string; color?: string } } {
  const dimension = naturalDimension(scope.inView, catalog);
  if (dimension === "industry") {
    return {
      dimension,
      groupOf: (job) => {
        const module = scope.inView.find((entry) => entry.id === job.moduleId);
        return module ? { key: module.id, label: module.name, color: module.tone.color } : { key: "other", label: "Other work" };
      },
    };
  }
  const categories = scope.inView[0] ? (catalog.byModule[scope.inView[0].id]?.categories ?? []) : [];
  const names =
    dimension === "jobType" ? (categories[0]?.jobTypes.map((jobType) => jobType.name) ?? []) : categories.map((c) => c.name);
  return {
    dimension,
    groupOf: (job) => {
      const wanted = (dimension === "jobType" ? job.title : job.serviceCategory).trim().toLowerCase();
      const name = names.find((entry) => entry.toLowerCase() === wanted);
      return name ? { key: name, label: name } : { key: "other", label: "Other work" };
    },
  };
}

export function useOperationsReport(scope: ReportScope): OperationsReport {
  const catalog = useCatalog();
  return useMemo(() => {
    const { dimension, groupOf } = durationGroups(scope, catalog);
    return {
      weeks: appointmentWeeks(scope.appointments, scope.now),
      reliability: reliability(scope.appointments, scope.jobs, techniciansInView(scope), scope.now),
      volume: volumeMonths(scope.months),
      durations: jobDurations(scope.jobs, groupOf),
      durationDimension: dimension,
      busy: busyGrid(scope.appointments, scope.businessHours),
    };
  }, [scope, catalog]);
}

/* ── Team ──────────────────────────────────────────────────────────────── */

export interface TeamReport {
  /** Technicians in view, by revenue this month. */
  technicians: TeamMember[];
  utilization: UtilizationRow[];
  sellers: SellerRow[];
}

export function useTeamReport(scope: ReportScope): TeamReport {
  return useMemo(() => {
    const technicians = rankTechnicians(techniciansInView(scope));
    return {
      technicians,
      utilization: utilizationRows(
        technicians,
        { appointments: scope.appointments, jobs: scope.jobs },
        scope.businessHours,
        scope.now,
      ),
      sellers: sellerRows(scope.team, scope.leads),
    };
  }, [scope]);
}

/* ── Financial ─────────────────────────────────────────────────────────── */

export interface FinancialReport {
  months: MoneyMonth[];
  /** The split the performance table shows. */
  split: ServiceSplit;
  /** What the revenue mix shows: industries when several are in view, else services. */
  mix: MixSlice[];
  mixDimension: SplitDimension;
  expenses: ExpenseSplit;
  customers: TopCustomers;
}

/** `dimension` asks for a split; one that says nothing here (industries with one in view) falls back to the natural one. */
export function useFinancialReport(scope: ReportScope, dimension: "industry" | "service"): FinancialReport {
  const catalog = useCatalog();
  const lookups = useLookups();
  return useMemo(() => {
    const natural = naturalDimension(scope.inView, catalog);
    const tableDimension: SplitDimension = natural === "industry" ? dimension : natural;
    const naturalSplit = serviceSplit(natural, scope.inView, catalog, scope.jobs, scope.current);
    const split =
      tableDimension === natural ? naturalSplit : serviceSplit(tableDimension, scope.inView, catalog, scope.jobs, scope.current);
    return {
      months: moneyMonths(scope.months),
      split,
      mix: mixSlices(naturalSplit, scope.inView),
      mixDimension: natural,
      expenses: expenseSplit(scope.expenses, scope.range, scope.current.costs),
      customers: topCustomers(scope.jobs, lookups.customer),
    };
  }, [scope, catalog, lookups, dimension]);
}

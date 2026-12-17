/**
 * The dashboard's read hooks: every number on the page is derived here (or in
 * the pure modules they call) from the store slices they depend on
 * (`useWorkspaceSlice`), memoised on those slices.
 */
import { useMemo } from "react";
import { paths } from "@/app/paths";
import type { ActivityFeedItem } from "@/components/shared/activity-feed";
import { type DateRangePreset, type ResolvedDateRange, resolveDateRange } from "@/components/shared/date-range";
import { useNow } from "@/components/shell/sync-clock";
import { useCatalog, useEnabledModules, useLookups, useSyncStatus, useWorkspaceSlice } from "@/store";
import {
  buildPeriodSource,
  isCovered,
  type MonthTotals,
  monthlyTotals,
  type PeriodSource,
  type PeriodTotals,
  totalsBetween,
  trailingRanges,
} from "./period";
import {
  type AttentionSummary,
  countQueued,
  type PipelineSummary,
  selectAttention,
  selectPipeline,
  selectTeamLeaders,
  selectToday,
  type TodaySchedule,
} from "./selectors";
import { type ServiceMix, selectServiceMix } from "./service-mix";

/** Points in each KPI sparkline. */
const TREND_POINTS = 8;

export interface DashboardMetrics {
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

export function useDashboardMetrics(preset: DateRangePreset): DashboardMetrics {
  const analytics = useWorkspaceSlice("analytics");
  const leads = useWorkspaceSlice("leads");
  const appointments = useWorkspaceSlice("appointments");
  const estimates = useWorkspaceSlice("estimates");
  const jobs = useWorkspaceSlice("jobs");
  const expenses = useWorkspaceSlice("expenses");
  // A minute tick keeps "today" honest on a page left open. The clock itself is read fresh on every
  // recompute: a lead created a moment ago is newer than the last tick and must still count.
  const tick = useNow(60_000);
  return useMemo(() => {
    const now = new Date(Math.max(tick, Date.now()));
    const source = buildPeriodSource({ analytics, leads, appointments, estimates, jobs, expenses }, now);
    const range = resolveDateRange(preset, now);
    return {
      range,
      current: totalsBetween(source, range.start, range.end),
      previous: isCovered(source, range.previousStart)
        ? totalsBetween(source, range.previousStart, range.previousEnd)
        : undefined,
      trend: trailingRanges(source, preset, now, TREND_POINTS).map((r) => totalsBetween(source, r.start, r.end)),
      months: monthlyTotals(source),
      source,
    };
  }, [analytics, leads, appointments, estimates, jobs, expenses, preset, tick]);
}

export function useTodaySchedule(): TodaySchedule & { now: number } {
  const appointments = useWorkspaceSlice("appointments");
  const now = useNow(30_000);
  const schedule = useMemo(() => selectToday(appointments, now), [appointments, now]);
  return { ...schedule, now };
}

export function usePipelineSummary(): PipelineSummary {
  const leads = useWorkspaceSlice("leads");
  return useMemo(() => selectPipeline(leads), [leads]);
}

export function useServiceMix(metrics: DashboardMetrics): ServiceMix {
  const modules = useEnabledModules();
  const catalog = useCatalog();
  const jobs = useWorkspaceSlice("jobs");
  const { source, range } = metrics;
  return useMemo(
    () => selectServiceMix({ modules, catalog, jobs, source, range }),
    [modules, catalog, jobs, source, range],
  );
}

export function useTeamLeaders(): ReturnType<typeof selectTeamLeaders> {
  const team = useWorkspaceSlice("team");
  return useMemo(() => selectTeamLeaders(team), [team]);
}

export function useAttention(): AttentionSummary {
  const leads = useWorkspaceSlice("leads");
  const estimates = useWorkspaceSlice("estimates");
  const jobs = useWorkspaceSlice("jobs");
  const sync = useSyncStatus();
  const syncEvents = useWorkspaceSlice("syncEvents");
  const queued = useMemo(() => countQueued(syncEvents), [syncEvents]);
  const lookups = useLookups();
  const now = useNow(60_000);
  return useMemo(
    () =>
      selectAttention({
        leads,
        estimates,
        jobs,
        sync,
        queued,
        customerName: (id) => lookups.customer(id)?.name ?? "Unknown customer",
        links: {
          integrations: paths.app.settingsTab("integrations"),
          lead: paths.app.lead,
          estimate: paths.app.estimate,
          job: paths.app.job,
        },
        now,
      }),
    [leads, estimates, jobs, sync, queued, lookups, now],
  );
}

export function useRecentActivity(limit: number): ActivityFeedItem[] {
  const activity = useWorkspaceSlice("activity");
  const lookups = useLookups();
  return useMemo(
    () =>
      activity
        .toSorted((a, b) => Date.parse(b.at) - Date.parse(a.at))
        .slice(0, limit)
        .map((item) => ({
          id: item.id,
          at: item.at,
          kind: item.kind,
          text: item.text,
          href: item.href,
          actor: lookups.member(item.actorId),
        })),
    [activity, lookups, limit],
  );
}

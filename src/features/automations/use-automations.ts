import { startOfDay } from "date-fns";
import { useMemo } from "react";
import { useNow } from "@/components/shell/sync-clock";
import { useCurrentCompany, useWorkspaceSlice } from "@/store";
import type { Automation, GhlStatus } from "@/types";
import { type LifecycleNodeId, lifecycleNodeOf } from "./lifecycle";
import {
  type AutomationTotals,
  automationTotals,
  dailyRuns,
  runsByWorkflow,
  sumSeries,
  type WorkflowRun,
} from "./selectors";

/** One workflow with everything the screen derives for it. */
export interface AutomationView {
  automation: Automation;
  node: LifecycleNodeId;
  /** Its runs in the sync log, newest first. */
  runs: WorkflowRun[];
  /** Runs per day for the last 30 days, oldest first. */
  series: number[];
}

export interface Connection {
  status: GhlStatus;
  /**
   * The workspace is suspended: GoHighLevel sync and workflows are paused
   * whatever the token's health, the team keeps working and changes queue.
   */
  paused: boolean;
  /** GoHighLevel is there to run workflows (connected, or degraded but up, and not paused). */
  live: boolean;
  /** When workflows stopped — the connection dropped, or the workspace was suspended. */
  lostAt?: string;
  locationName: string;
}

export interface AutomationsModel {
  views: AutomationView[];
  byId: ReadonlyMap<string, AutomationView>;
  totals: AutomationTotals;
  /** All workflows' runs per day. */
  series: number[];
  connection: Connection;
  /** Ticks every 30 s so relative times stay current. */
  now: number;
}

export function useAutomationsModel(): AutomationsModel {
  const company = useCurrentCompany();
  const automations = useWorkspaceSlice("automations");
  const syncEvents = useWorkspaceSlice("syncEvents");
  const analytics = useWorkspaceSlice("analytics");
  const now = useNow(30_000);
  // The series only change with the date, not with every tick of the clock.
  const day = startOfDay(now).getTime();
  const generatedAt = analytics.generatedAt;

  const runsByName = useMemo(() => runsByWorkflow(syncEvents), [syncEvents]);

  const views = useMemo(() => {
    const generatedMs = Date.parse(generatedAt);
    return automations.map((automation): AutomationView => {
      const runs = runsByName.get(automation.ghlWorkflowName) ?? [];
      const liveRuns = runs.filter((run) => Date.parse(run.at) > generatedMs).length;
      // Once this session has run it, `lastRunAt` is now: the seeded history ends at the newest run before that.
      const seededLastRunAt =
        liveRuns === 0 ? automation.lastRunAt : runs.find((run) => Date.parse(run.at) <= generatedMs)?.at;
      return {
        automation,
        node: lifecycleNodeOf(automation.trigger),
        runs,
        series: dailyRuns({ automation, liveRuns, seededLastRunAt, now: new Date(day) }),
      };
    });
  }, [automations, runsByName, generatedAt, day]);

  const byId = useMemo(() => new Map(views.map((view) => [view.automation.id, view])), [views]);
  const totals = useMemo(() => automationTotals(automations), [automations]);
  const series = useMemo(() => sumSeries(views.map((view) => view.series)), [views]);

  const { status, lastSyncAt, locationName } = company.ghl;
  // A suspension pauses GoHighLevel at the cut (`ghl.lastSyncAt`): the store fires no workflow then.
  const paused = company.status === "suspended";
  const connection = useMemo(
    (): Connection => ({
      status,
      paused,
      live: !paused && (status === "connected" || status === "degraded"),
      lostAt: paused || status === "disconnected" ? lastSyncAt : undefined,
      locationName,
    }),
    [status, paused, lastSyncAt, locationName],
  );

  return { views, byId, totals, series, connection, now };
}

import { type ReactElement, useMemo } from "react";
import { type StatCardProps, StatStrip } from "@/components/shared/stat-card";
import { money, number, percent } from "@/lib/format";
import { useWorkspaceSlice } from "@/store";
import { estimateStats } from "../lib/stats";

/** Month to date: what went out, what came back, and what is still with customers. */
export function EstimateStatStrip({ now }: { now: number }): ReactElement {
  const analytics = useWorkspaceSlice("analytics");
  const leads = useWorkspaceSlice("leads");
  const appointments = useWorkspaceSlice("appointments");
  const estimates = useWorkspaceSlice("estimates");
  const jobs = useWorkspaceSlice("jobs");
  const stats = useMemo(
    () => estimateStats({ analytics, leads, appointments, estimates, jobs }, new Date(now)),
    [analytics, leads, appointments, estimates, jobs, now],
  );

  const items: StatCardProps[] = [
    {
      label: "Sent this month",
      value: number(stats.sent),
      delta: stats.sentDelta,
      deltaLabel: stats.sentDelta === undefined ? "Month to date" : stats.comparisonLabel,
    },
    {
      label: "Acceptance rate",
      value: stats.acceptance === undefined ? "—" : percent(stats.acceptance),
      deltaLabel:
        stats.acceptance === undefined
          ? "Nothing sent yet this month"
          : `${number(stats.accepted)} accepted of ${number(stats.sent)} sent`,
    },
    {
      label: "Average estimate",
      value: stats.averageValue === undefined ? "—" : money(stats.averageValue),
      deltaLabel:
        stats.averageValue === undefined
          ? "Nothing sent yet"
          : stats.averageBasis === "month"
            ? "Per estimate sent this month"
            : "Per estimate sent recently",
    },
    {
      label: "Awaiting a decision",
      value: number(stats.awaitingCount),
      deltaLabel:
        stats.awaitingCount === 0
          ? "Nothing waiting on customers"
          : `${money(stats.awaitingValue)} · ${number(stats.viewedCount)} viewed`,
    },
  ];

  return <StatStrip items={items} />;
}

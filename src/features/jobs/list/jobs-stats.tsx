import { format } from "date-fns";
import type { ReactElement } from "react";
import { StatStrip } from "@/components/shared/stat-card";
import { money, moneyCompact, number, percent, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { type JobStats, RECENT_DAYS } from "../lib/rows";

/** Active work, what wraps up this week, budget trouble and the margin finished work earned. */
export function JobsStats({ stats }: { stats: JobStats }): ReactElement {
  return (
    <StatStrip
      size="compact"
      items={[
        {
          label: "Active jobs",
          value: number(stats.active),
          hint: stats.active > 0 ? `${moneyCompact(stats.activeValue)} under contract` : "Nothing open right now",
        },
        {
          label: "Completing this week",
          value: number(stats.dueThisWeek),
          hint:
            stats.overdue > 0
              ? `${plural(stats.overdue, "job")} past ${stats.overdue === 1 ? "its" : "their"} end date`
              : `Due by ${format(stats.weekEnd, "EEE, MMM d")}`,
        },
        {
          label: "Over budget",
          value: (
            <span className={cn(stats.overBudget > 0 && "text-warning-foreground")}>{number(stats.overBudget)}</span>
          ),
          hint:
            stats.overBudget > 0
              ? `${money(stats.overBudgetAmount)} past budget, active and recent`
              : stats.measured > 0
                ? "Every active and recent job is on budget"
                : "No active or recent jobs to measure",
        },
        {
          // "Job margin", as Finance and Reports call a job's revenue less its own costs.
          label: "Average job margin",
          value: stats.margin === undefined ? "—" : percent(stats.margin),
          hint:
            stats.marginJobs > 0
              ? `${plural(stats.marginJobs, "job")} finished in the last ${RECENT_DAYS} days`
              : `No jobs finished in the last ${RECENT_DAYS} days`,
        },
      ]}
    />
  );
}

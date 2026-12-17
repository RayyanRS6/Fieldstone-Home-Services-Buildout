import type { ReactElement } from "react";
import { type StatCardProps, StatStrip } from "@/components/shared/stat-card";
import { dateTime, money, number, plural, relativeTime } from "@/lib/format";
import { type CustomerSummary, isDeliveredJob } from "../selectors";
import type { CustomerRecords } from "./records";

export interface ProfileStatsProps {
  summary: CustomerSummary;
  records: CustomerRecords;
}

/** Lifetime value · Jobs · Open leads · Last contact. */
export function ProfileStats({ summary, records }: ProfileStatsProps): ReactElement {
  const delivered = records.jobs.filter(isDeliveredJob).length;
  const items: StatCardProps[] = [
    {
      label: "Lifetime value",
      value: money(summary.lifetimeValue),
      hint:
        delivered > 0
          ? `From ${plural(delivered, "completed job")}`
          : summary.lifetimeValue > 0
            ? "Completed work"
            : "No completed jobs yet",
    },
    {
      label: "Jobs",
      value: number(summary.jobs),
      hint: summary.activeJobs > 0 ? `${number(summary.activeJobs)} under way` : summary.jobs > 0 ? "None under way" : "None yet",
    },
    {
      label: "Open leads",
      value: number(summary.openLeads),
      hint: summary.openLeads > 0 ? `${money(summary.openLeadValue)} in play` : "None open",
    },
    {
      label: "Last contact",
      value: relativeTime(summary.lastContactAt),
      hint: dateTime(summary.lastContactAt),
    },
  ];
  return <StatStrip items={items} />;
}

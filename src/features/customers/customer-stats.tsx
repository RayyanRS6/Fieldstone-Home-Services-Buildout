import { format, subMonths } from "date-fns";
import { type ReactElement, useMemo } from "react";
import { type StatCardProps, StatStrip } from "@/components/shared/stat-card";
import { money, number, percent, plural } from "@/lib/format";
import { type CustomerSummary, customerStats } from "./selectors";

export interface CustomerStatStripProps {
  summaries: CustomerSummary[];
  now: number;
}

/** Total · New this month · Repeat customers · Average lifetime value — totals of the customer list itself. */
export function CustomerStatStrip({ summaries, now }: CustomerStatStripProps): ReactElement {
  const stats = useMemo(() => customerStats(summaries, new Date(now)), [summaries, now]);
  const lastMonth = format(subMonths(now, 1), "MMMM");
  const residential = stats.total - stats.commercial;

  const items: StatCardProps[] = [
    {
      label: "Total customers",
      value: number(stats.total),
      hint:
        stats.total === 0
          ? "None yet"
          : stats.commercial === 0
            ? "All residential"
            : residential === 0
              ? "All commercial"
              : `${number(residential)} residential · ${number(stats.commercial)} commercial`,
    },
    {
      label: "New this month",
      value: number(stats.newThisMonth),
      hint: `${number(stats.newLastMonth)} in ${lastMonth}`,
    },
    {
      label: "Repeat customers",
      value: number(stats.repeat),
      hint:
        stats.withJobs > 0
          ? `2+ jobs · ${percent(stats.repeat / stats.withJobs)} of customers served`
          : "Two or more jobs",
    },
    {
      label: "Average lifetime value",
      value: stats.paying > 0 ? money(stats.totalLifetimeValue / stats.paying) : "—",
      hint: stats.paying > 0 ? `Across ${plural(stats.paying, "paying customer")}` : "No completed jobs yet",
    },
  ];

  return <StatStrip items={items} />;
}

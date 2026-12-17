/** Overview: the monthly picture and the period's funnel. */
import type { FunnelStep } from "@/components/charts";
import type { MonthTotals, PeriodTotals } from "@/features/dashboard/period";
import { number } from "@/lib/format";
import { finishedMonths, whole } from "../scope";

export interface TrendRow {
  label: string;
  revenue: number;
  leads: number;
  jobs: number;
}

function toRow(month: MonthTotals): TrendRow {
  return {
    label: month.label,
    revenue: Math.round(month.revenue),
    leads: whole(month.leads),
    jobs: whole(month.jobsCompleted),
  };
}

export interface MonthlyPicture {
  /** Finished months, oldest first. */
  rows: TrendRow[];
  /** The month in progress, to date. */
  running: TrendRow | undefined;
  totals: Omit<TrendRow, "label">;
  /** The finished month with the most revenue. */
  best: TrendRow | undefined;
}

export function monthlyPicture(months: readonly MonthTotals[]): MonthlyPicture {
  const rows = finishedMonths(months).map(toRow);
  const last = months.at(-1);
  const totals = rows.reduce(
    (sum, row) => ({ revenue: sum.revenue + row.revenue, leads: sum.leads + row.leads, jobs: sum.jobs + row.jobs }),
    { revenue: 0, leads: 0, jobs: 0 },
  );
  const best = rows.reduce<TrendRow | undefined>((top, row) => (row.revenue > (top?.revenue ?? 0) ? row : top), undefined);
  return { rows, running: last ? toRow(last) : undefined, totals, best };
}

/**
 * A funnel narrows by definition, but a period's counts need not: estimates
 * built in the price calculator go out without a site visit. Each step is
 * capped at the one before it and the overflow is named in its hint, so the
 * step rates stay at or under 100% while the counts still match the KPIs.
 * A step is a whole number of people: values are rounded first, so each
 * step's rate is taken from the counts as printed, like the KPIs' rates
 * (and the Dashboard's funnel).
 */
export function funnelSteps(current: PeriodTotals): FunnelStep[] {
  const counts: [label: string, value: number, overflow: string][] = [
    ["Leads", whole(current.leads), ""],
    ["Site visits", whole(current.siteVisits), "for earlier leads"],
    ["Estimates sent", whole(current.estimatesSent), "without a visit"],
    ["Won", whole(current.estimatesAccepted), "from earlier estimates"],
  ];
  let cap = Number.POSITIVE_INFINITY;
  return counts.map(([label, value, overflow]) => {
    const shown = Math.min(value, cap);
    cap = shown;
    const extra = value - shown;
    return extra > 0 ? { label, value: shown, hint: `+${number(extra)} ${overflow}` } : { label, value: shown };
  });
}

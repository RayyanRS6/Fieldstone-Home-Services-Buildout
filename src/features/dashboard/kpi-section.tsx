import { BanknoteIcon, ClipboardCheckIcon, FileCheckIcon, PercentIcon } from "lucide-react";
import type { ReactElement } from "react";
import { paths } from "@/app/paths";
import { type StatCardProps, StatStrip } from "@/components/shared/stat-card";
import { change, money, number, percent, plural } from "@/lib/format";
import { type PeriodTotals, ratio } from "./period";
import type { DashboardMetrics } from "./use-dashboard-metrics";

const NO_BASELINE = "No earlier period to compare";

/**
 * Stands in for a rate or an average whose base is zero — a day with no
 * revenue has no margin, and "0%" (or a red "−45%") would claim one.
 */
const NO_VALUE = "—";

/** Relative change for amounts and counts; nothing when there is no baseline to compare with. */
function growth(current: number, previous: number | undefined): number | undefined {
  return previous !== undefined && previous > 0 ? change(current, previous) : undefined;
}

type Rate = (totals: PeriodTotals) => [part: number, whole: number];

/** A rate as a percentage, or a dash while it has no base. */
function rateText(totals: PeriodTotals, rate: Rate, digits = 0): string {
  const [part, whole] = rate(totals);
  return whole > 0 ? percent(part / whole, digits) : NO_VALUE;
}

/** Point difference for rates, e.g. 38% → 41% is +3.0%; nothing when either period's rate has no base. */
function shift(current: PeriodTotals, previous: PeriodTotals | undefined, rate: Rate): number | undefined {
  if (!previous) return undefined;
  const [part, whole] = rate(previous);
  const [currentPart, currentWhole] = rate(current);
  if (whole <= 0 || currentWhole <= 0) return undefined;
  return currentPart / currentWhole - part / whole;
}

/** A sparkline only says something when the series has more than one point and is not all zero. */
function trendOf(trend: readonly PeriodTotals[], pick: (totals: PeriodTotals) => number): number[] | undefined {
  const values = trend.map(pick);
  return values.length > 1 && values.some((value) => value > 0) ? values : undefined;
}

/*
 * Pro-rated history leaves fractions in the counts, but the tiles and the
 * funnel print whole ones — so every rate of counts is taken from the counts
 * as printed (rounded first), and a rate whose printed base is 0 reads "—".
 * Money stays exact.
 */
const conversionRate: Rate = (t) => [Math.round(t.estimatesAccepted), Math.round(t.leads)];
const acceptanceRate: Rate = (t) => [Math.round(t.estimatesAccepted), Math.round(t.estimatesSent)];
const marginRate: Rate = (t) => [t.revenue - t.costs, t.revenue];
/** Revenue per completed job, over the jobs as printed; none until a job is completed. */
const averageJob = (t: PeriodTotals): number | undefined => {
  const jobs = Math.round(t.jobsCompleted);
  return jobs > 0 ? t.revenue / jobs : undefined;
};

/**
 * The strip's tiles carry a sparkline, which only shows when the value row
 * leaves room for it — so the comparison moves to the line under the tile and
 * the chip stands alone beside the trend.
 */
function comparedBelow(delta: number | undefined, label: string): Pick<StatCardProps, "delta" | "hint"> {
  return delta === undefined ? { hint: NO_BASELINE } : { delta, hint: label };
}

export function KpiStrip({ metrics, className }: { metrics: DashboardMetrics; className?: string }): ReactElement {
  const { current, previous, trend, range } = metrics;
  const label = range.comparisonLabel;
  const items: StatCardProps[] = [
    {
      label: "Revenue",
      value: money(current.revenue),
      ...comparedBelow(growth(current.revenue, previous?.revenue), label),
      trend: trendOf(trend, (t) => t.revenue),
      href: paths.app.finance,
    },
    {
      label: "New leads",
      value: number(current.leads),
      ...comparedBelow(growth(current.leads, previous?.leads), label),
      trend: trendOf(trend, (t) => t.leads),
      href: paths.app.pipeline,
    },
    {
      label: "Lead → won",
      value: rateText(current, conversionRate, 1),
      ...comparedBelow(shift(current, previous, conversionRate), label),
      trend: trendOf(trend, (t) => ratio(...conversionRate(t))),
      href: paths.app.reports,
    },
    {
      label: "Jobs completed",
      value: number(current.jobsCompleted),
      ...comparedBelow(growth(current.jobsCompleted, previous?.jobsCompleted), label),
      trend: trendOf(trend, (t) => t.jobsCompleted),
      href: paths.app.jobs,
    },
  ];
  return <StatStrip className={className} items={items} />;
}

/**
 * The quieter second row: smaller values with the change chip beside them. The
 * strip above already names the comparison, so these tiles spend their one
 * line of meta on what the number is made of.
 */
export function SecondaryStats({ metrics, className }: { metrics: DashboardMetrics; className?: string }): ReactElement {
  const { current, previous } = metrics;
  const profit = current.revenue - current.costs;

  // The counts as printed — the rates in the hints are taken from these, never from the fractions behind them.
  const leads = Math.round(current.leads);
  const visits = Math.round(current.siteVisits);
  const sent = Math.round(current.estimatesSent);
  const accepted = Math.round(current.estimatesAccepted);
  const jobs = Math.round(current.jobsCompleted);
  const average = averageJob(current);
  const previousAverage = previous ? averageJob(previous) : undefined;

  // Each hint names its base; with no base yet it says what will fill it instead of printing "0 of 0".
  const items: StatCardProps[] = [
    {
      delta: growth(current.siteVisits, previous?.siteVisits),
      hint: leads > 0 ? `${percent(ratio(visits, leads))} of new leads` : "No new leads yet",
      href: paths.app.schedule,
      icon: ClipboardCheckIcon,
      label: "Site visits completed",
      value: number(visits),
    },
    {
      delta: shift(current, previous, acceptanceRate),
      hint: sent > 0 ? `${number(accepted)} accepted of ${number(sent)} sent` : "No estimates sent yet",
      href: paths.app.estimates,
      icon: FileCheckIcon,
      label: "Estimates accepted",
      value: rateText(current, acceptanceRate),
    },
    {
      delta: average === undefined ? undefined : growth(average, previousAverage),
      hint: jobs > 0 ? `Across ${plural(jobs, "completed job")}` : "No completed jobs yet",
      href: paths.app.jobs,
      icon: BanknoteIcon,
      label: "Average job value",
      value: average === undefined ? NO_VALUE : money(average),
    },
    {
      delta: shift(current, previous, marginRate),
      hint: current.revenue > 0 ? `${money(profit)} profit` : "No revenue yet",
      href: paths.app.finance,
      icon: PercentIcon,
      label: "Net margin",
      // One decimal, as Finance and Reports print every net margin.
      value: rateText(current, marginRate, 1),
    },
  ];
  return <StatStrip className={className} items={items} size="sm" />;
}

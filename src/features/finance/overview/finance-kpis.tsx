import type { ReactElement } from "react";
import { type StatCardProps, StatStrip } from "@/components/shared/stat-card";
import { type PeriodTotals, ratio } from "@/features/dashboard/period";
import type { FinancePeriod } from "@/features/finance/use-finance";
import { change, money, percent } from "@/lib/format";

const NO_BASELINE = "No earlier period to compare";

/** Stands in for a margin without revenue to divide by — "0%" would claim one. */
const NO_VALUE = "—";

const profitOf = (totals: PeriodTotals): number => totals.revenue - totals.costs;
const marginOf = (totals: PeriodTotals): number | undefined =>
  totals.revenue > 0 ? profitOf(totals) / totals.revenue : undefined;

/** Relative change for amounts; nothing when there is no positive baseline to compare with. */
function growth(current: number, previous: number | undefined): number | undefined {
  return previous !== undefined && previous > 0 ? change(current, previous) : undefined;
}

/** A sparkline only says something when the series has more than one point and is not all zero. */
function trendOf(trend: readonly PeriodTotals[], pick: (totals: PeriodTotals) => number): number[] | undefined {
  const values = trend.map(pick);
  return values.length > 1 && values.some((value) => value !== 0) ? values : undefined;
}

/**
 * Revenue · Expenses · Net profit · Net margin for the period, each against
 * the previous one. As on the dashboard, the comparison sits on the line under
 * each tile so the chip can stand beside the sparkline. Expenses invert the
 * delta: spending less is the good news.
 */
export function FinanceKpis({ period, className }: { period: FinancePeriod; className?: string }): ReactElement {
  const { current, previous, trend, range } = period;
  const compared = previous ? range.comparisonLabel : NO_BASELINE;
  const profit = profitOf(current);
  const margin = marginOf(current);
  const previousProfit = previous ? profitOf(previous) : undefined;
  const previousMargin = previous ? marginOf(previous) : undefined;
  /** Nothing booked in either period — a brand-new company: say so instead of comparing zeros. */
  const isQuiet = (pick: (totals: PeriodTotals) => number): boolean =>
    pick(current) === 0 && (previous === undefined || pick(previous) === 0);
  const quiet = (pick: (totals: PeriodTotals) => number, empty: string): string => (isQuiet(pick) ? empty : compared);
  const activity = (t: PeriodTotals): number => t.revenue + t.costs;

  const items: StatCardProps[] = [
    {
      label: "Revenue",
      value: money(current.revenue),
      delta: growth(current.revenue, previous?.revenue),
      hint: quiet((t) => t.revenue, "No completed work yet"),
      trend: trendOf(trend, (t) => t.revenue),
    },
    {
      label: "Expenses",
      value: money(current.costs),
      delta: growth(current.costs, previous?.costs),
      invertDelta: true,
      hint: quiet((t) => t.costs, "No expenses logged yet"),
      trend: trendOf(trend, (t) => t.costs),
    },
    {
      label: "Net profit",
      value: money(profit),
      delta: growth(profit, previousProfit),
      // Set against a loss (or nothing) a profit has no meaningful percentage: name the earlier figure instead.
      hint:
        previousProfit !== undefined && previousProfit <= 0 && !isQuiet(activity)
          ? `${money(previousProfit)} ${range.comparisonLabel}`
          : quiet(activity, "Revenue minus expenses"),
      trend: trendOf(trend, profitOf),
    },
    {
      label: "Net margin",
      value: margin === undefined ? NO_VALUE : percent(margin, 1),
      // Point difference, e.g. 38.0% → 41.2% is +3.2%; nothing when either period has no revenue.
      delta: margin !== undefined && previousMargin !== undefined ? margin - previousMargin : undefined,
      hint: margin === undefined ? "No revenue in this period" : compared,
      trend: trendOf(trend, (t) => ratio(profitOf(t), t.revenue)),
    },
  ];
  return <StatStrip className={className} items={items} />;
}

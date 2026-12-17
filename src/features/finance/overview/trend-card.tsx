import { type ReactElement, useMemo } from "react";
import { AreaTrend, ChartEmpty, ChartLegend, chartColor } from "@/components/charts";
import { SectionCard } from "@/components/shared/section-card";
import { type MonthTotals, ratio } from "@/features/dashboard/period";
import { money, moneyCompact, percent } from "@/lib/format";

const REVENUE = chartColor(0);
const EXPENSES = chartColor(2);
const PROFIT = chartColor(3);

// Profit is a plain line over the revenue and expense areas.
const SERIES = [
  { key: "revenue", label: "Revenue", color: REVENUE },
  { key: "expenses", label: "Expenses", color: EXPENSES },
  { key: "profit", label: "Net profit", color: PROFIT, variant: "line" },
] as const;

const CHART_HEIGHT = 248;

interface ChartRow {
  label: string;
  revenue: number;
  expenses: number;
  profit: number;
}

function toRow(month: MonthTotals): ChartRow {
  const revenue = Math.round(month.revenue);
  const expenses = Math.round(month.costs);
  return { label: month.label, revenue, expenses, profit: revenue - expenses };
}

/**
 * Twelve months of money in and out, with what was left. Only finished months
 * are plotted — a month three days old would end every line in a cliff — and
 * the month in progress is reported beside the legend, as on the dashboard.
 */
export function TrendCard({ months, className }: { months: readonly MonthTotals[]; className?: string }): ReactElement {
  const { rows, totals, running } = useMemo(() => {
    const finished = months.slice(0, -1).map(toRow);
    const sum = finished.reduce(
      (acc, row) => ({ revenue: acc.revenue + row.revenue, expenses: acc.expenses + row.expenses }),
      { revenue: 0, expenses: 0 },
    );
    const last = months.at(-1);
    return { rows: finished, totals: sum, running: last ? toRow(last) : undefined };
  }, [months]);

  const profit = totals.revenue - totals.expenses;
  const span = rows.length > 0 ? `${rows[0].label} – ${rows[rows.length - 1].label}` : "Monthly";
  const hasData = totals.revenue + totals.expenses > 0;

  return (
    <SectionCard
      className={className}
      contentClassName="flex flex-col gap-5"
      description={`${span} · by month`}
      title="Revenue, expenses & profit"
    >
      {hasData ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
            <ChartLegend
              items={[
                { label: "Revenue", color: REVENUE, value: money(totals.revenue) },
                { label: "Expenses", color: EXPENSES, value: money(totals.expenses) },
                { label: "Net profit", color: PROFIT, value: money(profit) },
              ]}
            />
            {running && running.revenue + running.expenses > 0 && (
              <span className="nums text-muted-foreground text-xs">
                {running.label} so far: {money(running.revenue)} in · {money(running.expenses)} out
              </span>
            )}
          </div>
          <AreaTrend
            axisFormat={moneyCompact}
            data={rows}
            format={money}
            height={CHART_HEIGHT}
            series={SERIES}
            xKey="label"
          />
        </>
      ) : (
        <ChartEmpty height={CHART_HEIGHT} label="Revenue and expenses add up here month by month" />
      )}
      <p className="-mt-1 text-muted-foreground text-xs">
        {totals.revenue > 0
          ? `${percent(ratio(profit, totals.revenue), 1)} net margin over ${rows.length} months · ${money(profit / rows.length)} profit a month on average`
          : "Completed jobs and logged expenses are totalled here each month"}
      </p>
    </SectionCard>
  );
}

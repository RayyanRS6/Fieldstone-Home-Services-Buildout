import { type ReactElement, type ReactNode, useMemo, useState } from "react";
import { AreaTrend, BarSeries, ChartEmpty, ChartLegend, chartColor } from "@/components/charts";
import { SectionCard } from "@/components/shared/section-card";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { money, moneyCompact, number, percent, plural } from "@/lib/format";
import { type MonthTotals, ratio } from "./period";

type ChartView = "money" | "volume";

const VIEWS: { value: ChartView; label: ReactNode; title: string }[] = [
  { value: "money", label: "Revenue", title: "Revenue & expenses" },
  {
    value: "volume",
    // The card title already says "Leads & jobs" once chosen; on a phone the switch keeps to one word.
    // Two flex items: the item's own gap is the space between them.
    label: (
      <>
        <span>Leads</span>
        <span className="hidden sm:inline">&amp; jobs</span>
      </>
    ),
    title: "Leads & jobs",
  },
];

const REVENUE = chartColor(0);
const EXPENSES = chartColor(2);
const LEADS = chartColor(0);
const JOBS = chartColor(1);

const MONEY_SERIES = [
  { key: "revenue", label: "Revenue", color: REVENUE },
  { key: "expenses", label: "Expenses", color: EXPENSES },
] as const;

const VOLUME_SERIES = [
  { key: "leads", label: "New leads", color: LEADS },
  { key: "jobs", label: "Jobs completed", color: JOBS },
] as const;

const CHART_HEIGHT = 248;

interface ChartRow {
  label: string;
  revenue: number;
  expenses: number;
  leads: number;
  jobs: number;
}

type Totals = Omit<ChartRow, "label">;

function toRow(month: MonthTotals): ChartRow {
  // Months at the live window's seam are counted pro rata, so counts are rounded for print.
  return {
    label: month.label,
    revenue: Math.round(month.revenue),
    expenses: Math.round(month.costs),
    leads: Math.round(month.leads),
    jobs: Math.round(month.jobsCompleted),
  };
}

function sum(rows: readonly ChartRow[]): Totals {
  return rows.reduce(
    (totals, row) => ({
      revenue: totals.revenue + row.revenue,
      expenses: totals.expenses + row.expenses,
      leads: totals.leads + row.leads,
      jobs: totals.jobs + row.jobs,
    }),
    { revenue: 0, expenses: 0, leads: 0, jobs: 0 },
  );
}

/**
 * Monthly history. Only finished months are plotted — a month three days old
 * would end every line in a cliff — and the month in progress is reported
 * beside the legend instead.
 */
export function RevenueCard({ months, className }: { months: readonly MonthTotals[]; className?: string }): ReactElement {
  const [view, setView] = useState<ChartView>("money");

  const { rows, totals, running } = useMemo(() => {
    const finished = months.slice(0, -1).map(toRow);
    const last = months.at(-1);
    return { rows: finished, totals: sum(finished), running: last ? toRow(last) : undefined };
  }, [months]);

  const current = VIEWS.find((option) => option.value === view) ?? VIEWS[0];
  const span = rows.length > 0 ? `${rows[0].label} – ${rows[rows.length - 1].label}` : "Monthly";
  const profit = totals.revenue - totals.expenses;

  return (
    <SectionCard
      action={
        <SegmentedControl aria-label="Chart" role="group" size="sm">
          {VIEWS.map((option) => (
            <SegmentedControlItem
              aria-pressed={option.value === view}
              data-pressed={option.value === view ? "" : undefined}
              key={option.value}
              onClick={() => setView(option.value)}
            >
              {option.label}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
      }
      className={className}
      contentClassName="flex flex-col gap-5"
      description={`${span} · by month`}
      title={current.title}
    >
      {view === "money" ? (
        <>
          <LegendRow
            running={running ? `${running.label} so far: ${money(running.revenue)}` : undefined}
            totals={
              <ChartLegend
                items={[
                  { label: "Revenue", color: REVENUE, value: money(totals.revenue) },
                  { label: "Expenses", color: EXPENSES, value: money(totals.expenses) },
                ]}
              />
            }
          />
          {totals.revenue + totals.expenses > 0 ? (
            <AreaTrend
              axisFormat={moneyCompact}
              data={rows}
              format={money}
              height={CHART_HEIGHT}
              series={MONEY_SERIES}
              xKey="label"
            />
          ) : (
            <ChartEmpty height={CHART_HEIGHT} label="Revenue shows here once the first job is completed" />
          )}
          <Footnote>
            {totals.revenue > 0
              ? `${money(profit)} profit · ${percent(ratio(profit, totals.revenue), 1)} net margin over ${rows.length} months`
              : "Completed jobs and their costs add up here month by month"}
          </Footnote>
        </>
      ) : (
        <>
          <LegendRow
            running={
              running
                ? `${running.label} so far: ${plural(running.leads, "lead")} · ${plural(running.jobs, "job")}`
                : undefined
            }
            totals={
              <ChartLegend
                items={[
                  { label: "New leads", color: LEADS, value: number(totals.leads) },
                  { label: "Jobs completed", color: JOBS, value: number(totals.jobs) },
                ]}
              />
            }
          />
          {totals.leads + totals.jobs > 0 ? (
            <BarSeries data={rows} format={number} height={CHART_HEIGHT} series={VOLUME_SERIES} xKey="label" />
          ) : (
            <ChartEmpty height={CHART_HEIGHT} label="Leads and completed jobs show here month by month" />
          )}
          <Footnote>
            {totals.leads > 0
              ? `Averaging ${number(totals.leads / rows.length)} new leads and ${number(totals.jobs / rows.length)} completed jobs a month`
              : "New leads from every source are counted here"}
          </Footnote>
        </>
      )}
    </SectionCard>
  );
}

function LegendRow({ totals, running }: { totals: ReactNode; running: string | undefined }): ReactElement {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
      {totals}
      {running && <span className="nums text-muted-foreground text-xs">{running}</span>}
    </div>
  );
}

function Footnote({ children }: { children: string }): ReactElement {
  return <p className="-mt-1 text-muted-foreground text-xs">{children}</p>;
}

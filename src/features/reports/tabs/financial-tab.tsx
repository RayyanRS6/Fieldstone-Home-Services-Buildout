import { ReceiptTextIcon, UsersRoundIcon, WrenchIcon } from "lucide-react";
import { type ReactElement, useState } from "react";
import { useNavigate } from "react-router";
import { paths } from "@/app/paths";
import { AreaTrend, BarList, BarSeries, ChartEmpty, ChartLegend, chartColor, Donut } from "@/components/charts";
import { type DataTableColumn, DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ModuleDot, ModuleIcon, ModuleList } from "@/components/shared/module-badge";
import { PersonCell } from "@/components/shared/person";
import { SectionCard } from "@/components/shared/section-card";
import { ratio } from "@/features/dashboard/period";
import { money, moneyCompact, percent, plural, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CustomerRow, ExpenseSplit, MoneyMonth, ServiceRow, SplitDimension } from "../metrics/financial";
import { CHART_HEIGHT, enter, Footnote, LegendRow, Meter, TAB_GRID, ViewSwitch } from "../parts";
import type { ReportScope } from "../scope";
import { useFinancialReport } from "../use-reports";

const REVENUE = chartColor(0);
const COSTS = chartColor(2);
const PROFIT = chartColor(3);
const AVERAGE = chartColor(1);

const MONEY_SERIES = [
  { key: "revenue", label: "Revenue", color: REVENUE },
  { key: "costs", label: "Costs", color: COSTS },
] as const;

const DIMENSION_NAME: Record<SplitDimension, string> = {
  industry: "Industry",
  service: "Service",
  jobType: "Job type",
};

type MoneyView = "revenue" | "profit";

/** A little taller than the other charts: the card sits beside the revenue mix and its legend. */
const TREND_HEIGHT = 264;

function span(months: readonly MoneyMonth[]): string {
  return months.length > 0 ? `${months[0].label} – ${months[months.length - 1].label}` : "Monthly";
}

export function FinancialTab({ scope }: { scope: ReportScope }): ReactElement {
  const [dimension, setDimension] = useState<"industry" | "service">("industry");
  const report = useFinancialReport(scope, dimension);
  const { months, split, mix, mixDimension, expenses, customers } = report;
  const period = scope.range.label.toLowerCase();
  const mixTotal = mix.reduce((sum, slice) => sum + slice.value, 0);

  return (
    <div className={TAB_GRID}>
      <MoneyTrendCard
        className={cn(enter(0), "md:col-span-2 xl:col-span-8")}
        months={months}
        narrowed={scope.focus !== undefined}
        running={scope.months.at(-1)}
      />

      <SectionCard
        className={cn(enter(1), "md:col-span-2 xl:col-span-4")}
        description={`By ${DIMENSION_NAME[mixDimension].toLowerCase()}${split.serviceName ? ` of ${split.serviceName.toLowerCase()}` : ""} · ${period}`}
        title="Revenue mix"
      >
        {mixTotal > 0 ? (
          <Donut
            centerLabel="Revenue"
            centerValue={moneyCompact(mixTotal)}
            data={mix}
            format={moneyCompact}
            height={200}
            legend="bottom"
          />
        ) : (
          <ChartEmpty height={220} label="Revenue by service shows once jobs are completed in the period" />
        )}
      </SectionCard>

      <SectionCard
        action={
          scope.inView.length > 1 ? (
            <ViewSwitch
              label="Break down by"
              onChange={setDimension}
              options={[
                { value: "industry", label: "Industry" },
                { value: "service", label: "Service" },
              ]}
              value={dimension}
            />
          ) : undefined
        }
        className={cn(enter(2), "md:col-span-2 xl:col-span-12")}
        description={`Revenue ${period} · jobs, averages and margins from completed jobs on record`}
        flush={split.rows.length > 0}
        footer={
          split.rows.length > 0
            ? "Job margin is revenue less the job’s own labor and materials, before overhead."
            : undefined
        }
        title={`Performance by ${DIMENSION_NAME[split.dimension].toLowerCase()}`}
      >
        {split.rows.length > 0 ? (
          <PerformanceTable dimension={split.dimension} rows={split.rows} showModule={scope.inView.length > 1} />
        ) : (
          <EmptyState
            compact
            description="Revenue, job counts and margins per service line up here."
            icon={WrenchIcon}
            title="No services to compare yet"
          />
        )}
      </SectionCard>

      <ExpensesCard className={cn(enter(3), "xl:col-span-5")} costs={scope.current.costs} period={period} split={expenses} />

      <AverageJobCard className={cn(enter(4), "xl:col-span-7")} months={months} />

      <SectionCard
        className={cn(enter(5), "md:col-span-2 xl:col-span-12")}
        description={
          customers.rows.length > 0
            ? `By revenue from completed jobs on record · ${plural(customers.customers, "customer")}, ${money(customers.total)} in all`
            : "By revenue from their completed jobs on record"
        }
        flush={customers.rows.length > 0}
        title="Top customers"
      >
        {customers.rows.length > 0 ? (
          <CustomerTable rows={customers.rows} showModules={scope.inView.length > 1} total={customers.total} />
        ) : (
          <EmptyState
            compact
            description="Customers with completed jobs are ranked here by what they spent."
            icon={UsersRoundIcon}
            title="No completed jobs on record"
          />
        )}
      </SectionCard>
    </div>
  );
}

function MoneyTrendCard({
  months,
  running,
  narrowed,
  className,
}: {
  months: MoneyMonth[];
  running: { label: string; revenue: number; costs: number } | undefined;
  /** One industry in view: its costs are the business's, split by its share of revenue. */
  narrowed: boolean;
  className?: string;
}): ReactElement {
  const [view, setView] = useState<MoneyView>("revenue");
  const totals = months.reduce(
    (sum, month) => ({ revenue: sum.revenue + month.revenue, costs: sum.costs + month.costs }),
    { revenue: 0, costs: 0 },
  );
  const profit = totals.revenue - totals.costs;
  const hasData = totals.revenue + totals.costs > 0;

  return (
    <SectionCard
      action={
        <ViewSwitch
          label="Chart"
          onChange={setView}
          options={[
            { value: "revenue", label: "Revenue & costs" },
            { value: "profit", label: "Profit" },
          ]}
          value={view}
        />
      }
      className={className}
      contentClassName="flex flex-col gap-5"
      description={`${span(months)} · by month${narrowed ? " · costs shared out by revenue" : ""}`}
      title={view === "revenue" ? "Revenue & costs" : "Net profit"}
    >
      <LegendRow aside={running ? `${running.label} so far: ${money(running.revenue)} revenue` : undefined}>
        {view === "revenue" ? (
          <ChartLegend
            items={[
              { label: "Revenue", color: REVENUE, value: money(totals.revenue) },
              { label: "Costs", color: COSTS, value: money(totals.costs) },
            ]}
          />
        ) : (
          <ChartLegend items={[{ label: "Net profit", color: PROFIT, value: money(profit) }]} />
        )}
      </LegendRow>
      {!hasData ? (
        <ChartEmpty height={TREND_HEIGHT} label="Revenue and costs add up here month by month" />
      ) : view === "revenue" ? (
        <AreaTrend
          axisFormat={moneyCompact}
          data={months}
          format={money}
          height={TREND_HEIGHT}
          series={MONEY_SERIES}
          xKey="label"
        />
      ) : (
        <BarSeries
          axisFormat={moneyCompact}
          data={months}
          format={money}
          height={TREND_HEIGHT}
          series={[{ key: "profit", label: "Net profit", color: PROFIT }]}
          xKey="label"
        />
      )}
      <Footnote>
        {totals.revenue > 0
          ? `${money(profit)} net profit · ${percent(ratio(profit, totals.revenue), 1)} net margin over ${plural(months.length, "month")}`
          : "Completed jobs and their costs add up here month by month"}
      </Footnote>
    </SectionCard>
  );
}

function PerformanceTable({
  rows,
  dimension,
  showModule,
}: {
  rows: ServiceRow[];
  dimension: SplitDimension;
  showModule: boolean;
}): ReactElement {
  const columns: DataTableColumn<ServiceRow>[] = [
    {
      id: "label",
      header: DIMENSION_NAME[dimension],
      cell: (row) => (
        <span className="flex min-w-0 items-center gap-2.5">
          {dimension === "industry" ? (
            <ModuleIcon moduleId={row.moduleId} size="sm" />
          ) : (
            showModule && <ModuleDot moduleId={row.moduleId} />
          )}
          <span className="truncate font-medium">{row.label}</span>
        </span>
      ),
      sortValue: (row) => row.label,
      className: "max-w-0 w-full min-w-44",
    },
    {
      id: "revenue",
      header: "Revenue",
      cell: (row) => <span className="nums font-medium">{row.revenue > 0 ? money(row.revenue) : "—"}</span>,
      sortValue: (row) => row.revenue,
      align: "right",
      className: "whitespace-nowrap",
    },
    {
      id: "share",
      header: "Share",
      cell: (row) => (
        <span className="flex items-center gap-2">
          <Meter value={row.share} />
          <span className="nums w-9 shrink-0 text-end text-muted-foreground text-xs">{percent(row.share)}</span>
        </span>
      ),
      sortValue: (row) => row.share,
      hideBelow: "sm",
      className: "w-40 min-w-32",
    },
    {
      id: "jobs",
      header: "Jobs",
      cell: (row) => <span className="nums">{row.jobs}</span>,
      sortValue: (row) => row.jobs,
      align: "right",
      hideBelow: "md",
    },
    {
      id: "average",
      header: "Avg job",
      cell: (row) => <span className="nums">{row.averageJob === undefined ? "—" : money(row.averageJob)}</span>,
      sortValue: (row) => row.averageJob ?? -1,
      align: "right",
      hideBelow: "md",
      className: "whitespace-nowrap",
    },
    {
      id: "margin",
      header: "Job margin",
      cell: (row) =>
        row.jobMargin === undefined ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <span className="flex items-center gap-2">
            <Meter color="var(--chart-4)" value={row.jobMargin} />
            <span className="nums w-9 shrink-0 text-end text-muted-foreground text-xs">{percent(row.jobMargin)}</span>
          </span>
        ),
      sortValue: (row) => row.jobMargin ?? -1,
      hideBelow: "sm",
      className: "w-40 min-w-32",
    },
  ];

  return (
    <DataTable
      columns={columns}
      getRowId={(row) => row.key}
      initialSort={{ id: "revenue", direction: "desc" }}
      mobileCard={(row) => (
        <div className="flex min-w-0 items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="flex min-w-0 items-center gap-2">
              {showModule && <ModuleDot moduleId={row.moduleId} />}
              <span className="truncate font-medium text-sm">{row.label}</span>
            </span>
            <span className="nums text-muted-foreground text-xs">
              {percent(row.share)} of revenue · {plural(row.jobs, "job")}
              {row.jobMargin === undefined ? "" : ` · ${percent(row.jobMargin)} job margin`}
            </span>
          </div>
          <span className="nums shrink-0 font-medium text-sm">{row.revenue > 0 ? money(row.revenue) : "—"}</span>
        </div>
      )}
      rows={rows}
    />
  );
}

function ExpensesCard({
  split,
  costs,
  period,
  className,
}: {
  split: ExpenseSplit;
  costs: number;
  period: string;
  className?: string;
}): ReactElement {
  const [top] = split.slices;
  return (
    <SectionCard
      className={className}
      description={
        top ? `${money(costs)} ${period} · ${top.label.toLowerCase()} is the biggest cost` : `What the business spent ${period}`
      }
      footer={
        split.slices.length > 0
          ? split.window === "period"
            ? // Counted, not logged: rejected expenses are no cost, so Finance's list of the period can hold more.
              `Split by the ${plural(split.sample, "expense")} counted in the period`
            : `Split by the mix of the ${plural(split.sample, "expense")} on record`
          : undefined
      }
      title="Expenses by category"
    >
      {split.slices.length > 0 ? (
        <BarList
          format={money}
          items={split.slices.map((slice) => ({
            label: slice.label,
            value: slice.value,
            hint: percent(slice.share),
            color: COSTS,
          }))}
        />
      ) : (
        <EmptyState
          compact
          description="Materials, fuel, payroll and overhead are split out here as expenses are logged."
          icon={ReceiptTextIcon}
          title="No expenses yet"
        />
      )}
    </SectionCard>
  );
}

function AverageJobCard({ months, className }: { months: MoneyMonth[]; className?: string }): ReactElement {
  const withJobs = months.filter((month) => month.averageJob > 0);
  const average = withJobs.length > 0 ? withJobs.reduce((sum, month) => sum + month.averageJob, 0) / withJobs.length : 0;
  const high = withJobs.reduce<MoneyMonth | undefined>((top, month) => (month.averageJob > (top?.averageJob ?? 0) ? month : top), undefined);
  return (
    <SectionCard
      className={className}
      contentClassName="flex flex-col gap-5"
      description={`${span(months)} · revenue per completed job`}
      title="Average job value"
    >
      <LegendRow aside={high ? `Highest: ${high.label} at ${money(high.averageJob)}` : undefined}>
        <ChartLegend items={[{ label: "Monthly average", color: AVERAGE, value: average > 0 ? money(average) : "—" }]} />
      </LegendRow>
      {withJobs.length > 0 ? (
        <AreaTrend
          axisFormat={moneyCompact}
          data={months}
          format={money}
          height={CHART_HEIGHT}
          series={[{ key: "averageJob", label: "Average job", color: AVERAGE }]}
          variant="line"
          xKey="label"
        />
      ) : (
        <ChartEmpty height={CHART_HEIGHT} label="Average job value shows once jobs are completed" />
      )}
    </SectionCard>
  );
}

function CustomerTable({
  rows,
  total,
  showModules,
}: {
  rows: CustomerRow[];
  total: number;
  showModules: boolean;
}): ReactElement {
  const navigate = useNavigate();
  const columns: DataTableColumn<CustomerRow>[] = [
    {
      id: "customer",
      header: "Customer",
      cell: ({ customer }) => (
        <PersonCell
          hue={customer.hue}
          initials={customer.initials}
          name={customer.name}
          secondary={`${customer.address.city} · ${customer.type === "commercial" ? "Business" : "Residential"}`}
          size="sm"
        />
      ),
      sortValue: ({ customer }) => customer.name,
      className: "max-w-0 w-full min-w-48",
    },
    ...(showModules
      ? [
          {
            id: "industries",
            header: "Industries",
            cell: (row: CustomerRow) => <ModuleList moduleIds={row.moduleIds} size="sm" />,
            hideBelow: "lg",
          } satisfies DataTableColumn<CustomerRow>,
        ]
      : []),
    {
      id: "jobs",
      header: "Jobs",
      cell: (row) => <span className="nums">{row.jobs}</span>,
      sortValue: (row) => row.jobs,
      align: "right",
      hideBelow: "md",
    },
    {
      id: "last",
      header: "Last job",
      cell: (row) => <span className="nums text-muted-foreground">{shortDate(row.lastJobAt)}</span>,
      sortValue: (row) => Date.parse(row.lastJobAt),
      align: "right",
      hideBelow: "md",
      className: "whitespace-nowrap",
    },
    {
      id: "share",
      header: "Share",
      cell: (row) => (
        <span className="flex items-center gap-2">
          <Meter value={ratio(row.revenue, total)} />
          <span className="nums w-9 shrink-0 text-end text-muted-foreground text-xs">{percent(ratio(row.revenue, total))}</span>
        </span>
      ),
      sortValue: (row) => row.revenue,
      hideBelow: "lg",
      className: "w-40 min-w-32",
    },
    {
      id: "revenue",
      header: "Revenue",
      cell: (row) => <span className="nums font-medium">{money(row.revenue)}</span>,
      sortValue: (row) => row.revenue,
      align: "right",
      className: "whitespace-nowrap",
    },
  ];

  return (
    <DataTable
      columns={columns}
      getRowId={(row) => row.customer.id}
      initialSort={{ id: "revenue", direction: "desc" }}
      mobileCard={(row) => (
        <div className="flex min-w-0 items-center justify-between gap-3">
          <PersonCell
            hue={row.customer.hue}
            initials={row.customer.initials}
            name={row.customer.name}
            secondary={`${plural(row.jobs, "job")} · last ${shortDate(row.lastJobAt)}`}
            size="sm"
          />
          <span className="nums shrink-0 font-medium text-sm">{money(row.revenue)}</span>
        </div>
      )}
      onRowClick={(row) => navigate(paths.app.customer(row.customer.id))}
      rows={rows}
    />
  );
}

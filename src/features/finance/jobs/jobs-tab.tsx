import { HammerIcon } from "lucide-react";
import { type ReactElement, useMemo } from "react";
import { useNavigate } from "react-router";
import { paths } from "@/app/paths";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { Money } from "@/components/shared/money";
import { SectionCard } from "@/components/shared/section-card";
import { type StatCardProps, StatStrip } from "@/components/shared/stat-card";
import { JobStatusBadge } from "@/components/shared/status-badge";
import { PERIOD_PHRASE } from "@/features/finance/labels";
import { type JobBookSummary, type JobFinancials, marginDistribution, summarizeJobs } from "@/features/finance/model/job-financials";
import { CostLegend } from "@/features/finance/parts/cost-bar";
import { type FinancePeriod, useJobBook } from "@/features/finance/use-finance";
import { money, number, percent, plural } from "@/lib/format";
import { useEnabledModules, useWorkspaceSlice } from "@/store";
import { CostMixCard } from "./cost-mix-card";
import { BudgetCell, CostCell, jobColumns, MarginCell } from "./job-columns";
import { MarginDistributionCard } from "./margin-distribution-card";

const PAGE_SIZE = 15;

function kpis(summary: JobBookSummary): StatCardProps[] {
  const none = summary.count === 0;
  return [
    {
      label: "Jobs in period",
      value: number(summary.count),
      hint: none ? "Nothing finished or under way" : `${number(summary.finished)} finished · ${number(summary.open)} open`,
    },
    {
      label: "Average job margin",
      value: summary.averageMargin === undefined ? "—" : percent(summary.averageMargin, 1),
      hint:
        summary.finished > 0
          ? `${plural(summary.finished, "finished job")}, weighted by revenue`
          : "Shows once a job is finished",
    },
    {
      label: "Jobs over budget",
      value: number(summary.overBudget),
      hint: none
        ? "Costs vs each job's budget"
        : summary.overBudget > 0
          ? `${money(summary.overBy)} over in total`
          : "Every job inside its budget",
    },
    {
      label: "Unbilled revenue",
      value: money(summary.unbilled),
      hint:
        summary.unbilledJobs > 0
          ? `On ${plural(summary.unbilledJobs, "completed job")} not yet invoiced`
          : summary.finished > 0
            ? "Every completed job is invoiced"
            : "Completed jobs waiting for an invoice",
    },
  ];
}

/**
 * Revenue, costs and margin job by job: finished jobs on their actual costs,
 * open ones projected on their budget.
 */
export function JobsTab({ period }: { period: FinancePeriod }): ReactElement {
  const navigate = useNavigate();
  const modules = useEnabledModules();
  const jobs = useWorkspaceSlice("jobs");
  const rows = useJobBook(period);
  const summary = useMemo(() => summarizeJobs(rows), [rows]);
  const bands = useMemo(() => marginDistribution(rows), [rows]);
  const columns = useMemo(() => jobColumns({ showIndustry: modules.length > 1 }), [modules.length]);

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-12">
      <StatStrip className="animate-enter [--i:1] lg:col-span-12" items={kpis(summary)} />
      <MarginDistributionCard
        bands={bands}
        className="animate-enter [--i:2] lg:col-span-7"
        finished={summary.finished}
        periodLabel={period.range.label}
      />
      <CostMixCard className="animate-enter [--i:3] lg:col-span-5" rows={rows} />
      <SectionCard
        action={rows.length > 0 ? <CostLegend className="max-md:hidden" /> : undefined}
        className="animate-enter [--i:4] lg:col-span-12"
        description={
          rows.length > 0
            ? `${plural(rows.length, "job")} finished ${PERIOD_PHRASE[period.preset]} or still open`
            : period.range.label
        }
        flush
        footer={
          rows.length > 0
            ? "Open jobs are projected on their budget, or on their costs so far once those run past it."
            : undefined
        }
        title="Job profitability"
      >
        <DataTable
          columns={columns}
          empty={
            jobs.length === 0 ? (
              <EmptyState
                compact
                description="Won estimates become jobs, and each one shows here with its revenue, costs and margin."
                icon={HammerIcon}
                title="No jobs yet"
              />
            ) : (
              <EmptyState
                compact
                description={`No job was finished ${PERIOD_PHRASE[period.preset]} and none is under way. Pick a longer period above.`}
                icon={HammerIcon}
                title="No jobs in this period"
              />
            )
          }
          getRowId={(row) => row.job.id}
          initialSort={{ id: "job", direction: "desc" }}
          mobileCard={(row) => <JobCard row={row} />}
          onRowClick={(row) => navigate(paths.app.job(row.job.id))}
          pageSize={PAGE_SIZE}
          rows={rows}
        />
      </SectionCard>
    </div>
  );
}

function JobCard({ row }: { row: JobFinancials }): ReactElement {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium text-sm leading-5">{row.job.title}</span>
          <span className="truncate text-muted-foreground text-xs leading-4">
            <span className="font-mono text-[11px]">{row.job.number}</span> · {row.customerName}
          </span>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <Money className="font-medium text-sm" value={row.job.revenue} />
          <MarginCell row={row} />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-xs">
        <JobStatusBadge status={row.job.status} />
        <span className="flex items-center gap-3">
          <CostCell row={row} />
          <BudgetCell row={row} />
        </span>
      </div>
    </div>
  );
}

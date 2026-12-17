import type { ReactElement } from "react";
import type { DataTableColumn } from "@/components/shared/data-table";
import { Money } from "@/components/shared/money";
import { ModuleIcon } from "@/components/shared/module-badge";
import { JobStatusBadge } from "@/components/shared/status-badge";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { JOB_STATUS } from "@/data/labels";
import { MODULE_BY_ID } from "@/data/modules";
import type { JobFinancials } from "@/features/finance/model/job-financials";
import { CostBar, describeCosts } from "@/features/finance/parts/cost-bar";
import { MarginMeter } from "@/features/finance/parts/margin-meter";
import { money } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface JobColumnOptions {
  /** Lead each job with its trade's icon — only worth it when the company has more than one trade. */
  showIndustry: boolean;
}

/*
 * Columns by the width the panel leaves the table (the sidebar is full from lg):
 *
 *   sm   job · revenue · costs · margin
 *   md   + budget
 *   xl   + status · profit, and the costs split bar
 *
 * The job number and the trade ride along in the job cell, so the table fits
 * a 1280px laptop without scrolling sideways.
 */
export function jobColumns({ showIndustry }: JobColumnOptions): DataTableColumn<JobFinancials>[] {
  return [
    {
      id: "job",
      header: "Job",
      cell: (row) => <JobCell row={row} showIndustry={showIndustry} />,
      sortValue: (row) => row.job.number,
      className: "w-full max-w-0 min-w-48",
    },
    {
      id: "status",
      header: "Status",
      cell: (row) => <JobStatusBadge status={row.job.status} />,
      sortValue: (row) => JOB_STATUS[row.job.status].label,
      hideBelow: "xl",
    },
    {
      id: "revenue",
      header: "Revenue",
      cell: (row) => <Money value={row.job.revenue} />,
      sortValue: (row) => row.job.revenue,
      align: "right",
    },
    {
      id: "costs",
      header: "Costs",
      cell: (row) => <CostCell row={row} wideOnly />,
      sortValue: (row) => row.costs,
      align: "right",
    },
    {
      id: "profit",
      header: "Profit",
      // An open job's profit is revenue − budget (or the costs so far, if more): a projection, labelled like its margin.
      cell: (row) => (
        <span className="inline-flex flex-col items-end align-middle">
          <Money
            className={cn(row.profit < 0 ? "text-destructive-foreground" : !row.finished && "text-muted-foreground")}
            value={row.profit}
          />
          {!row.finished && <span className="text-[11px] text-muted-foreground leading-4">Projected</span>}
        </span>
      ),
      sortValue: (row) => row.profit,
      align: "right",
      hideBelow: "xl",
    },
    {
      id: "margin",
      header: "Margin",
      cell: (row) => <MarginCell row={row} />,
      sortValue: (row) => row.margin ?? Number.NEGATIVE_INFINITY,
      align: "right",
    },
    {
      id: "budget",
      header: "Budget",
      cell: (row) => <BudgetCell row={row} />,
      sortValue: (row) => (row.budget > 0 ? row.variance : Number.NEGATIVE_INFINITY),
      align: "right",
      hideBelow: "md",
    },
  ];
}

/** Title, then number and customer; the trade's icon in front when there are several. */
function JobCell({ row, showIndustry }: { row: JobFinancials; showIndustry: boolean }): ReactElement {
  const trade = MODULE_BY_ID[row.job.moduleId].name;
  return (
    <div className="flex min-w-0 items-center gap-3">
      {showIndustry && (
        <Tooltip>
          <TooltipTrigger render={<span className="inline-flex shrink-0" />}>
            <ModuleIcon moduleId={row.job.moduleId} size="sm" />
            <span className="sr-only">{trade}</span>
          </TooltipTrigger>
          <TooltipPopup>{trade}</TooltipPopup>
        </Tooltip>
      )}
      <div className="flex min-w-0 flex-col">
        <span className="truncate font-medium">{row.job.title}</span>
        <span className="truncate text-muted-foreground text-xs leading-4">
          <span className="font-mono text-[11px]">{row.job.number}</span> · {row.customerName}
        </span>
      </div>
    </div>
  );
}

/**
 * The split bar and the total, with the split in words on hover. In the table
 * the bar needs the room a laptop gives it (`wideOnly`); the total always shows.
 */
export function CostCell({ row, wideOnly = false }: { row: JobFinancials; wideOnly?: boolean }): ReactElement {
  if (row.costs <= 0) {
    return <span className="text-muted-foreground">{row.finished ? "$0" : "Not started"}</span>;
  }
  const words = describeCosts(row.job.costs);
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="inline-flex items-center justify-end gap-2.5 align-middle" />}>
        <CostBar className={wideOnly ? "max-xl:hidden" : undefined} costs={row.job.costs} />
        <Money className="min-w-16 text-right" value={row.costs} />
        <span className="sr-only">: {words}</span>
      </TooltipTrigger>
      <TooltipPopup>{words}</TooltipPopup>
    </Tooltip>
  );
}

/** An open job's margin is a projection, so it reads quieter than a finished one's. */
export function MarginCell({ row }: { row: JobFinancials }): ReactElement {
  return (
    <span className="inline-flex flex-col items-end align-middle">
      <MarginMeter className={cn(!row.finished && "opacity-64")} margin={row.margin} />
      {!row.finished && row.margin !== undefined && (
        <span className="text-[11px] text-muted-foreground leading-4">Projected</span>
      )}
    </span>
  );
}

/** Over budget in the destructive tone; otherwise what is left (open) or what was saved (finished). */
export function BudgetCell({ row }: { row: JobFinancials }): ReactElement {
  if (row.budget <= 0) return <span className="text-faint">No budget</span>;
  if (row.overBudget) {
    return <span className="nums font-medium text-destructive-foreground">{money(row.variance)} over</span>;
  }
  const left = -row.variance;
  if (left < 0.5) return <span className="text-muted-foreground">On budget</span>;
  return (
    <span className="nums text-muted-foreground">
      {money(left)} {row.finished ? "under" : "left"}
    </span>
  );
}

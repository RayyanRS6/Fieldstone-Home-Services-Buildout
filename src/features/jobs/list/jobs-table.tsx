import { type ReactElement, useMemo } from "react";
import { useNavigate } from "react-router";
import { paths } from "@/app/paths";
import { type DataTableColumn, DataTable } from "@/components/shared/data-table";
import { ModuleBadge, ModuleIcon } from "@/components/shared/module-badge";
import { Money } from "@/components/shared/money";
import { PersonCell } from "@/components/shared/person";
import { SectionCard } from "@/components/shared/section-card";
import { JobStatusBadge } from "@/components/shared/status-badge";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { JOB_STATUS } from "@/data/labels";
import { MODULE_BY_ID } from "@/data/modules";
import { money, percent, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { dateSpan, daysOverdue } from "../lib/dates";
import { isFinished, marginTone, shownMargin, TONE_TEXT } from "../lib/job-math";
import type { JobRow } from "../lib/rows";
import { BudgetMarker } from "../parts/budget-marker";
import { ProgressBar } from "../parts/progress-bar";

function MarginCell({ row }: { row: JobRow }): ReactElement {
  const { value, basis } = shownMargin(row.job, row.money);
  if (value === undefined) return <span className="text-muted-foreground">—</span>;
  return (
    <span
      className="inline-flex items-baseline justify-end gap-1"
      title={basis === "projected" ? "Projected: assumes the rest of the budget is spent" : "Gross margin"}
    >
      {basis === "projected" && <span className="text-muted-foreground text-xs">proj.</span>}
      <span className={cn("nums font-medium", TONE_TEXT[marginTone(value)])}>{percent(value)}</span>
    </span>
  );
}

/** Title, then number and customer; the trade's icon in front when the company has several (as in Finance). */
function JobCell({ row, showModule }: { row: JobRow; showModule: boolean }): ReactElement {
  const { job, customerName } = row;
  const trade = MODULE_BY_ID[job.moduleId].name;
  return (
    <div className="flex min-w-0 items-center gap-3">
      {showModule && (
        <Tooltip>
          <TooltipTrigger render={<span className="inline-flex shrink-0" />}>
            <ModuleIcon moduleId={job.moduleId} size="sm" />
            <span className="sr-only">{trade}</span>
          </TooltipTrigger>
          <TooltipPopup>{trade}</TooltipPopup>
        </Tooltip>
      )}
      <div className="flex min-w-0 flex-col">
        <span className="truncate font-medium">{job.title}</span>
        <span className="truncate text-muted-foreground text-xs leading-4">
          <span className="font-mono text-[11px]">{job.number}</span> · {customerName}
        </span>
      </div>
    </div>
  );
}

function StageCell({ row }: { row: JobRow }): ReactElement {
  const { job, stage } = row;
  return (
    <div className="flex w-full min-w-0 flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2 text-xs leading-4">
        <span className="truncate text-muted-foreground">
          {isFinished(job.status) ? "All stages done" : (stage?.stage.name ?? "Not started")}
        </span>
        <span className="nums shrink-0 font-medium">{job.progress}%</span>
      </div>
      <ProgressBar job={job} />
    </div>
  );
}

function JobMobileCard({ row, showModule }: { row: JobRow; showModule: boolean }): ReactElement {
  const { job, money: m, customerName, leadTech, stage } = row;
  const late = daysOverdue(job) > 0;
  const margin = shownMargin(job, m);
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs">
        <span className="font-mono text-[11px]">{job.number}</span>
        <span aria-hidden="true">·</span>
        <span className={cn("nums truncate", late && "font-medium text-warning-foreground")}>
          {dateSpan(job.scheduledStart, job.scheduledEnd)}
        </span>
        <JobStatusBadge className="ms-auto shrink-0" size="sm" status={job.status} />
      </div>
      <div className="min-w-0">
        <p className="text-pretty font-medium text-sm leading-5">{job.title}</p>
        <p className="truncate text-muted-foreground text-xs leading-4">
          {customerName}
          {leadTech && ` · ${leadTech.name}`}
        </p>
      </div>
      {!isFinished(job.status) && (
        <div className="flex items-center gap-3">
          <ProgressBar className="flex-1" job={job} />
          <span className="nums shrink-0 text-muted-foreground text-xs">
            {stage?.stage.name ?? "Not started"} · {job.progress}%
          </span>
        </div>
      )}
      <div className="flex min-w-0 items-center gap-2 text-xs">
        <span className="nums font-medium">{money(job.revenue)}</span>
        {margin.value !== undefined && (
          <span className={cn("nums", TONE_TEXT[marginTone(margin.value)])}>
            {percent(margin.value)} {margin.basis === "projected" ? "proj. margin" : "margin"}
          </span>
        )}
        <span className="ms-auto flex items-center gap-1.5">
          {showModule && <ModuleBadge moduleId={job.moduleId} size="sm" />}
          <BudgetMarker money={m} />
        </span>
      </div>
    </div>
  );
}

export interface JobsTableProps {
  rows: JobRow[];
  showModule: boolean;
  /** Card header, e.g. "Completed". */
  title: string;
}

export function JobsTable({ rows, showModule, title }: JobsTableProps): ReactElement {
  const navigate = useNavigate();

  /*
   * Columns by the width the panel leaves the table (the sidebar is full from lg):
   *
   *   sm   job · status · revenue · margin
   *   md   + stage
   *   xl   + lead tech · cost to date
   *   90rem (1440) + dates
   *
   * The number and the trade ride along in the job cell, so every column fits
   * the card from a 1280px laptop up without scrolling sideways.
   */
  const columns = useMemo(
    (): DataTableColumn<JobRow>[] => [
      {
        id: "job",
        header: "Job",
        cell: (row) => <JobCell row={row} showModule={showModule} />,
        sortValue: (row) => row.job.number,
        className: "w-full max-w-0 min-w-48",
      },
      {
        id: "status",
        header: "Status",
        cell: (row) => <JobStatusBadge status={row.job.status} />,
        sortValue: (row) => JOB_STATUS[row.job.status].label,
      },
      {
        id: "stage",
        header: "Stage",
        cell: (row) => <StageCell row={row} />,
        sortValue: (row) => row.job.progress,
        className: "w-44 max-w-44",
        hideBelow: "md",
      },
      {
        id: "lead",
        header: "Lead tech",
        cell: (row) =>
          row.leadTech ? (
            <PersonCell
              hue={row.leadTech.hue}
              initials={row.leadTech.initials}
              name={row.leadTech.name}
              size="xs"
              titled
            />
          ) : (
            <span className="text-muted-foreground">Unassigned</span>
          ),
        sortValue: (row) => row.leadTech?.name ?? "",
        className: "w-40 max-w-40",
        hideBelow: "xl",
      },
      {
        id: "dates",
        header: "Dates",
        cell: (row) => (
          <span
            className={cn(
              "nums whitespace-nowrap text-muted-foreground",
              daysOverdue(row.job) > 0 && "font-medium text-warning-foreground",
            )}
          >
            {dateSpan(row.job.scheduledStart, row.job.scheduledEnd)}
          </span>
        ),
        sortValue: (row) => row.job.scheduledStart,
        // DataTable's breakpoints stop at xl; dates need the room a 1440px screen leaves.
        className: "max-[90rem]:hidden",
      },
      {
        id: "revenue",
        header: "Revenue",
        cell: (row) => <Money value={row.job.revenue} />,
        sortValue: (row) => row.job.revenue,
        align: "right",
      },
      {
        id: "cost",
        header: "Cost to date",
        cell: (row) => (
          <span className="inline-flex flex-col items-end">
            <Money className={cn(row.money.overBudget && "text-destructive-foreground")} value={row.money.cost} />
            {row.money.overBudget && (
              <span className="nums text-destructive-foreground text-xs">{money(row.money.variance)} over</span>
            )}
          </span>
        ),
        sortValue: (row) => row.money.cost,
        align: "right",
        hideBelow: "xl",
      },
      {
        id: "margin",
        header: "Margin",
        cell: (row) => <MarginCell row={row} />,
        sortValue: (row) => shownMargin(row.job, row.money).value ?? Number.NEGATIVE_INFINITY,
        align: "right",
      },
    ],
    [showModule],
  );

  const revenue = rows.reduce((sum, row) => sum + row.job.revenue, 0);

  return (
    <SectionCard description={`${plural(rows.length, "job")} · ${money(revenue)} contract value`} flush title={title}>
      <DataTable
        columns={columns}
        getRowId={(row) => row.job.id}
        initialSort={{ id: "job", direction: "desc" }}
        mobileCard={(row) => <JobMobileCard row={row} showModule={showModule} />}
        onRowClick={(row) => navigate(paths.app.job(row.job.id))}
        pageSize={12}
        rows={rows}
      />
    </SectionCard>
  );
}

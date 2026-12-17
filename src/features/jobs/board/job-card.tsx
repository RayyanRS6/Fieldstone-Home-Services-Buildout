import { FlagIcon } from "lucide-react";
import { memo, type ReactElement } from "react";
import { BOARD_CARD } from "@/components/shared/board-styles";
import { ModuleBadge } from "@/components/shared/module-badge";
import { AvatarStack } from "@/components/shared/person";
import { money, percent } from "@/lib/format";
import { cn } from "@/lib/utils";
import { daysOverdue, dateSpan } from "../lib/dates";
import { isFinished, marginTone, TONE_TEXT } from "../lib/job-math";
import type { JobRow } from "../lib/rows";
import { BudgetMarker } from "../parts/budget-marker";
import { ProgressBar } from "../parts/progress-bar";

/** What finished work still owes the office: an invoice to send, or a payment to collect. */
function settlement(row: JobRow): string {
  const { job } = row;
  if (job.status === "invoiced") {
    const due = job.revenue - job.paid;
    return due > 0 ? `${money(due)} due` : "Paid in full";
  }
  const unbilled = job.revenue - job.invoiced;
  return unbilled > 0 ? `${money(unbilled)} unbilled` : "Fully invoiced";
}

/**
 * The face of a job on the board: number and dates, title, customer, where the
 * work stands (stage + progress, or margin once finished), crew and budget health.
 * Pure: a drag re-renders the card around it, never this.
 */
export const JobCardContent = memo(function JobCardContent({
  row,
  showModule,
}: {
  row: JobRow;
  showModule: boolean;
}): ReactElement {
  const { job, money: m, stage, crew, customerName } = row;
  const finished = isFinished(job.status);
  const late = daysOverdue(job);

  return (
    <>
      <div className="flex min-w-0 items-center gap-2 text-muted-foreground text-xs leading-5">
        <span className="shrink-0 font-mono text-[11px] tracking-tight">{job.number}</span>
        <span
          className={cn("nums min-w-0 truncate", late > 0 && "font-medium text-warning-foreground")}
          title={late > 0 ? `${late} ${late === 1 ? "day" : "days"} past the scheduled end` : undefined}
        >
          {dateSpan(job.scheduledStart, job.scheduledEnd)}
        </span>
        {job.priority === "high" && (
          <span className="ms-auto flex shrink-0 items-center text-warning-foreground" title="High priority">
            <FlagIcon aria-hidden="true" className="size-3.5" />
            <span className="sr-only">High priority</span>
          </span>
        )}
      </div>

      <p className="mt-1 line-clamp-2 text-pretty font-medium text-foreground text-sm leading-5">{job.title}</p>
      <div className="mt-0.5 flex min-w-0 items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-muted-foreground text-xs leading-5">{customerName}</span>
        {showModule && <ModuleBadge className="shrink-0" moduleId={job.moduleId} size="sm" />}
      </div>

      {finished ? (
        <div className="mt-2.5 flex items-baseline justify-between gap-2 text-xs leading-4">
          <span className="truncate text-muted-foreground">{settlement(row)}</span>
          {m.margin !== undefined && (
            <span className={cn("nums shrink-0 font-medium", TONE_TEXT[marginTone(m.margin)])}>
              {percent(m.margin)} margin
            </span>
          )}
        </div>
      ) : (
        <div className="mt-2.5 flex flex-col gap-1.5">
          <span className="truncate text-muted-foreground text-xs leading-4" title={stage?.stage.name}>
            {stage?.stage.name ?? "Not started"}
          </span>
          <div className="flex items-center gap-2">
            <ProgressBar className="flex-1" job={job} />
            <span className="nums w-8 shrink-0 text-right font-medium text-foreground text-xs leading-4">
              {job.progress}%
            </span>
          </div>
        </div>
      )}

      <div className="mt-3 flex min-w-0 items-center justify-between gap-2">
        {crew.length > 0 ? (
          <AvatarStack className="shrink-0" max={3} people={crew} size="xs" />
        ) : (
          <span className="text-muted-foreground text-xs">No crew yet</span>
        )}
        <BudgetMarker money={m} />
      </div>
    </>
  );
});

/** Shared card chrome: the board's cards and the drag overlay. */
export const JOB_CARD_SURFACE = cn(BOARD_CARD, "block outline-none");

import { CalendarDaysIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { ModuleIcon } from "@/components/shared/module-badge";
import { AvatarStack } from "@/components/shared/person";
import { JobStatusBadge } from "@/components/shared/status-badge";
import { MODULE_BY_ID } from "@/data/modules";
import { money, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { JobStatus } from "@/types";
import { daysOverdue } from "../lib/dates";
import { isFinished } from "../lib/job-math";
import type { JobRow } from "../lib/rows";
import { ProgressBar } from "../parts/progress-bar";

// Keep open work at the top of the list, preserving the workspace order within each status.
const LIST_ORDER: JobStatus[] = ["in_progress", "scheduled", "on_hold", "completed", "invoiced", "cancelled"];

export function JobsList({ rows, showModule }: { rows: JobRow[]; showModule: boolean }): ReactElement {
  const ordered = [...rows].sort((a, b) => LIST_ORDER.indexOf(a.job.status) - LIST_ORDER.indexOf(b.job.status));
  return (
    <ul className="@container space-y-2.5">
      {ordered.map(({ job, customerName, crew, workflow, stage }) => (
        <li key={job.id}>
          <Link
            className="grid items-center gap-x-6 gap-y-3.5 rounded-2xl border bg-card p-4 shadow-xs outline-none transition-[border-color,box-shadow] duration-150 hover:border-input hover:shadow-sm focus-visible:ring-3 focus-visible:ring-ring/50 @[50rem]:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_13rem_6.5rem]"
            to={paths.app.job(job.id)}
          >
            <div className="flex min-w-0 items-center gap-3">
              <ModuleIcon className="bg-muted text-muted-foreground dark:bg-muted dark:text-muted-foreground" size="lg" moduleId={job.moduleId} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-baseline gap-x-2 @[50rem]:flex-nowrap">
                  <span className="min-w-0 truncate font-semibold text-sm" title={job.title}>{job.title}</span>
                  <span className="nums shrink-0 text-muted-foreground text-xs">{job.number}</span>
                </p>
                <p className="truncate text-[13px] text-muted-foreground">
                  {customerName}{showModule && " · " + MODULE_BY_ID[job.moduleId].name}
                </p>
              </div>
              <JobStatusBadge className="@[50rem]:hidden" status={job.status} />
            </div>
            <div className="min-w-0">
              <div className="nums mb-1.5 flex justify-between gap-2 text-xs">
                <span className="truncate text-muted-foreground">
                  {workflow.totalTasks ? `${workflow.doneTasks} of ${workflow.totalTasks} steps` : stage?.stage.name ?? "Progress"}
                </span>
                <span className="font-medium">{job.progress}%</span>
              </div>
              <ProgressBar job={job} />
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[13px]">
              {crew.length > 0 && <AvatarStack max={3} people={crew} size="sm" />}
              <span className={cn("flex items-center gap-1.5 text-muted-foreground", daysOverdue(job) > 0 && "text-warning-foreground")}>
                <CalendarDaysIcon aria-hidden="true" className="size-3.5" />
                {isFinished(job.status) || job.status === "cancelled" ? "End" : "Due"} {shortDate(job.scheduledEnd)}
              </span>
              <span className="nums ms-auto font-semibold @[50rem]:hidden">{money(job.revenue)}</span>
            </div>
            <div className="hidden flex-col items-end gap-1 @[50rem]:flex">
              <span className="nums font-semibold text-sm">{money(job.revenue)}</span>
              <JobStatusBadge status={job.status} />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

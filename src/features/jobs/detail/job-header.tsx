import { CalendarDaysIcon, CalendarPlusIcon, MessageSquareIcon, ReceiptIcon, UserRoundIcon, UsersIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { ModuleBadge } from "@/components/shared/module-badge";
import { PageHeader } from "@/components/shared/page";
import { AvatarStack } from "@/components/shared/person";
import { ToneBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { PRIORITY } from "@/data/labels";
import { firstName, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { JobStatus } from "@/types";
import { dateSpan, daysOverdue } from "../lib/dates";
import type { JobRow } from "../lib/rows";
import { StatusMenu } from "./status-menu";

export interface JobHeaderProps {
  row: JobRow;
  showModule: boolean;
  onStatus: (status: JobStatus) => void;
  onLogExpense: () => void;
  onManageCrew: () => void;
}

const META_ITEM = "inline-flex min-w-0 items-center gap-1.5 text-muted-foreground text-sm";

/** Number, title, status, who it is for, when, and who is on it — plus the three things the office does from here. */
export function JobHeader({ row, showModule, onStatus, onLogExpense, onManageCrew }: JobHeaderProps): ReactElement {
  const { job, customerName, crew, leadTech } = row;
  const late = daysOverdue(job);
  const priority = PRIORITY[job.priority];

  return (
    <PageHeader
      actions={
        <>
          {/* On phones the three share one row, with shorter labels. */}
          <Button
            className="max-sm:flex-1"
            render={<Link to={paths.app.inboxFor(job.customerId)} />}
            variant="outline"
          >
            <MessageSquareIcon aria-hidden="true" />
            <span className="sm:hidden">Message</span>
            <span className="max-sm:hidden">Message customer</span>
          </Button>
          <Button
            className="max-sm:flex-1"
            render={<Link to={paths.app.appointmentNew({ type: "job", jobId: job.id })} />}
            variant="outline"
          >
            <CalendarPlusIcon aria-hidden="true" />
            <span className="sm:hidden">Book</span>
            <span className="max-sm:hidden">Add appointment</span>
          </Button>
          <Button className="max-sm:flex-1" data-testid="job-log-expense" onClick={onLogExpense}>
            <ReceiptIcon aria-hidden="true" />
            <span className="sm:hidden">Expense</span>
            <span className="max-sm:hidden">Log expense</span>
          </Button>
        </>
      }
      backTo={{ label: "Jobs", to: paths.app.jobs }}
      eyebrow={<span className="font-mono tracking-tight">{job.number}</span>}
      title={job.title}
    >
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-2">
            <StatusMenu onSelect={onStatus} status={job.status} />
            {showModule && <ModuleBadge moduleId={job.moduleId} size="lg" withIcon />}
            {job.priority !== "medium" && (
              <ToneBadge size="lg" tone={priority.tone}>
                {priority.label} priority
              </ToneBadge>
            )}
          </div>
          <Link
            className={cn(
              META_ITEM,
              "rounded-sm outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
            )}
            to={paths.app.customer(job.customerId)}
          >
            <UserRoundIcon aria-hidden="true" className="size-4 shrink-0" />
            <span className="truncate">{customerName}</span>
          </Link>
          <span className={META_ITEM}>
            <CalendarDaysIcon aria-hidden="true" className="size-4 shrink-0" />
            <span className="nums">{dateSpan(job.scheduledStart, job.scheduledEnd)}</span>
            {late > 0 && (
              <span className="nums font-medium text-warning-foreground">
                · {plural(late, "day")} late
              </span>
            )}
          </span>
        </div>

        <div className="flex min-w-0 items-center gap-3">
          {crew.length > 0 ? (
            <>
              <AvatarStack max={5} people={crew} size="sm" />
              <span className="min-w-0 truncate text-muted-foreground text-sm">
                {leadTech ? (
                  <>
                    <span className="font-medium text-foreground">
                      <span className="sm:hidden">{firstName(leadTech.name)}</span>
                      <span className="max-sm:hidden">{leadTech.name}</span>
                    </span>{" "}
                    leads
                    {crew.length > 1 && (
                      <>
                        <span className="sm:hidden"> · +{crew.length - 1}</span>
                        <span className="max-sm:hidden"> · {plural(crew.length - 1, "crew member")}</span>
                      </>
                    )}
                  </>
                ) : (
                  plural(crew.length, "crew member")
                )}
              </span>
            </>
          ) : (
            <span className="text-muted-foreground text-sm">No crew assigned yet</span>
          )}
          <Button
            className="-ms-1 shrink-0 text-muted-foreground hover:text-foreground"
            data-testid="job-manage-crew"
            onClick={onManageCrew}
            size="sm"
            variant="ghost"
          >
            <UsersIcon aria-hidden="true" />
            Manage crew
          </Button>
        </div>
      </div>
    </PageHeader>
  );
}

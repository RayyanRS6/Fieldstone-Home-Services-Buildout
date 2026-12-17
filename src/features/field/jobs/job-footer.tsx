import { CircleCheckIcon, CircleSlashIcon, PauseIcon, PlayIcon } from "lucide-react";
import type { ReactElement } from "react";
import { FieldActionBar, useFieldActions } from "@/components/shell/field-screen";
import { Button } from "@/components/ui/button";
import { StopStepButton } from "@/features/field/today/next-stop-card";
import { longDate } from "@/lib/format";
import type { Appointment, Job } from "@/types";

function Summary({ job }: { job: Job }): ReactElement {
  const cancelled = job.status === "cancelled";
  const Icon = cancelled ? CircleSlashIcon : CircleCheckIcon;
  return (
    <div className="flex min-h-12 items-center gap-3" role="status">
      <span
        className={
          cancelled
            ? "flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
            : "flex size-9 shrink-0 items-center justify-center rounded-full bg-success/8 text-success-foreground dark:bg-success/16"
        }
      >
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-medium text-[15px] leading-5">
          {cancelled
            ? "This job was cancelled"
            : `Completed ${job.completedAt ? longDate(job.completedAt) : ""}`.trim()}
        </span>
        <span className="text-pretty text-[13px] text-muted-foreground leading-5">
          {cancelled
            ? "Check with dispatch if that's news to you."
            : job.status === "invoiced"
              ? "Invoiced — nothing left to do on site."
              : "The office sends the invoice from here."}
        </span>
      </span>
    </div>
  );
}

export interface JobFooterProps {
  job: Job;
  /**
   * Today's crew day, when more of the job is still to come after it: the
   * footer then walks the day (on my way → start → finish for today) instead
   * of offering to complete the whole job.
   */
  crewDay?: Appointment;
  onPause: () => void;
  onComplete: () => void;
}

/**
 * The job's one next step, pinned at the bottom: Start → Pause / Complete →
 * Resume, or a read-only summary once the job is closed.
 */
export function JobFooter({ job, crewDay, onPause, onComplete }: JobFooterProps): ReactElement {
  const actions = useFieldActions();

  switch (job.status) {
    case "scheduled":
      return (
        <FieldActionBar>
          <Button onClick={() => actions.setJobStatus(job.id, "in_progress")}>
            <PlayIcon aria-hidden="true" />
            Start job
          </Button>
        </FieldActionBar>
      );
    case "in_progress":
      return (
        <FieldActionBar>
          <Button onClick={onPause} variant="outline">
            <PauseIcon aria-hidden="true" />
            Pause
          </Button>
          {crewDay ? (
            <StopStepButton stop={crewDay} />
          ) : (
            <Button onClick={onComplete}>
              <CircleCheckIcon aria-hidden="true" />
              Complete job
            </Button>
          )}
        </FieldActionBar>
      );
    case "on_hold":
      return (
        <FieldActionBar>
          <Button onClick={() => actions.setJobStatus(job.id, "in_progress")}>
            <PlayIcon aria-hidden="true" />
            Resume job
          </Button>
        </FieldActionBar>
      );
    default:
      return <Summary job={job} />;
  }
}

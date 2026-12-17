import { type ReactElement, useState } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { plural } from "@/lib/format";
import { useWorkspaceActions } from "@/store";
import type { Job } from "@/types";

export interface CompleteJobDialogProps {
  /** The job to complete; the dialog is open while it is set. */
  job: Job | undefined;
  onOpenChange: (open: boolean) => void;
  /** Runs after the job is marked completed. */
  onCompleted?: () => void;
}

/**
 * Completing a job ticks its open tasks and starts the review request in
 * GoHighLevel, so it is always confirmed — from the board and the job page alike.
 */
export function CompleteJobDialog({ job, onOpenChange, onCompleted }: CompleteJobDialogProps): ReactElement {
  const actions = useWorkspaceActions();
  // Keeps the last job on screen while the dialog animates out.
  const [shown, setShown] = useState(job);
  if (job && job !== shown) setShown(job);
  const display = job ?? shown;
  const open = display?.tasks.filter((task) => !task.done).length ?? 0;

  return (
    <ConfirmDialog
      confirmLabel="Mark completed"
      description={
        <>
          This triggers the review-request workflow in GoHighLevel.
          {open > 0 && ` The ${plural(open, "open task")} on the job will be checked off.`}
        </>
      }
      onConfirm={() => {
        if (!job) return;
        actions.setJobStatus(job.id, "completed");
        onCompleted?.();
      }}
      onOpenChange={onOpenChange}
      open={job !== undefined}
      title={`Mark ${display?.number ?? "this job"} completed?`}
    />
  );
}

import type { ReactElement } from "react";
import { JOB_STATUS, TONE_COLOR } from "@/data/labels";
import { cn } from "@/lib/utils";
import type { Job } from "@/types";

export function ProgressBar({ job, className }: { job: Job; className?: string }): ReactElement {
  const value = job.progress;
  const clamped = Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));
  return (
    <div
      aria-label={job.number + " progress"}
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={Math.round(clamped)}
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-current/15", className)}
      style={{ color: TONE_COLOR[JOB_STATUS[job.status].tone] }}
      role="progressbar"
    >
      <div
        className="h-full rounded-full bg-current transition-[width] duration-500 ease-(--ease-out-quint) motion-reduce:transition-none"
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

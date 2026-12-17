import { PauseIcon } from "lucide-react";
import type { ReactElement } from "react";
import { relativeTime } from "@/lib/format";
import { useLookups } from "@/store";
import type { JobNote } from "@/types";

/** Why the job is on hold — the latest issue flagged on it — so nobody resumes blind. */
export function HoldNotice({ reason }: { reason: JobNote | undefined }): ReactElement {
  const author = useLookups().member(reason?.authorId);
  return (
    <div
      className="flex animate-enter items-start gap-3 rounded-2xl bg-warning/8 p-4 dark:bg-warning/16"
      role="status"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-background/80 text-warning-foreground dark:bg-background/40">
        <PauseIcon aria-hidden="true" className="size-4.5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="font-semibold text-[15px] leading-6">This job is on hold</p>
        <p className="text-pretty text-sm leading-5">
          {reason ? reason.body : "Check with dispatch before picking it back up."}
        </p>
        {reason && (
          <p className="nums text-[13px] text-muted-foreground leading-5">
            {[author?.name, relativeTime(reason.at)].filter(Boolean).join(" · ")}
          </p>
        )}
      </div>
    </div>
  );
}

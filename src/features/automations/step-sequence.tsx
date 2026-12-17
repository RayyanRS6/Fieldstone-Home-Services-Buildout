import { Fragment, type ReactElement } from "react";
import { cn } from "@/lib/utils";
import type { AutomationStep } from "@/types";
import { describeSteps, STEP_META, shortWait } from "./meta";

/**
 * A workflow's steps as a row of small icons — "SMS → 1d → Email → Task" —
 * with "+N" once there are more than `max`.
 */
export function StepSequence({
  steps,
  max = 4,
  className,
}: {
  steps: readonly AutomationStep[];
  max?: number;
  className?: string;
}): ReactElement {
  const visible = steps.slice(0, max);
  const overflow = steps.length - visible.length;
  const description = describeSteps(steps);
  return (
    <div
      aria-label={`Steps: ${description}`}
      className={cn("flex min-w-0 items-center gap-1", className)}
      role="img"
      title={description}
    >
      {visible.map((step, index) => {
        const { icon: Icon } = STEP_META[step.type];
        return (
          <Fragment key={step.id}>
            {index > 0 && <span aria-hidden="true" className="h-px w-1.5 shrink-0 bg-border" />}
            {step.type === "wait" ? (
              <span className="nums flex h-6 shrink-0 items-center gap-0.5 rounded-md border border-dashed px-1.5 text-[11px] text-muted-foreground">
                <Icon aria-hidden="true" className="size-3" />
                {shortWait(step.detail)}
              </span>
            ) : (
              <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                <Icon aria-hidden="true" className="size-3.5" />
              </span>
            )}
          </Fragment>
        );
      })}
      {overflow > 0 && <span className="nums ms-1 shrink-0 text-muted-foreground text-xs">+{overflow}</span>}
    </div>
  );
}

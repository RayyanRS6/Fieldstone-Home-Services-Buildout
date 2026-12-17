import { CheckIcon, ChevronDownIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import type { JobTask } from "@/types";
import { type StagePlan, stageGroupId } from "./job-model";
import { TaskCheck } from "./task-check";

export interface StageGroupsProps {
  stages: readonly StagePlan[];
  /** Stage ids whose tasks are showing. */
  openIds: ReadonlySet<string>;
  onOpenChange: (stageId: string, open: boolean) => void;
  editable: boolean;
  onToggle: (task: JobTask) => void;
}

function StageMarker({ plan }: { plan: StagePlan }): ReactElement {
  if (plan.state === "done") {
    return (
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-foreground text-background">
        <CheckIcon aria-hidden="true" className="size-3.5" strokeWidth={3} />
      </span>
    );
  }
  return (
    <span className="nums flex size-7 shrink-0 items-center justify-center rounded-full border font-semibold text-muted-foreground text-xs">
      {plan.step}
    </span>
  );
}

/**
 * The job's other stages as collapsible groups: finished ones with a check
 * and their count, upcoming ones muted. Tasks inside can still be ticked —
 * work rarely happens strictly in order.
 */
export function StageGroups({ stages, openIds, onOpenChange, editable, onToggle }: StageGroupsProps): ReactElement {
  return (
    <ul className="overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-xs/5">
      {stages.map((plan) => {
        const done = plan.state === "done";
        const open = openIds.has(plan.stage.id);
        return (
          <li className="scroll-mt-20 border-t first:border-t-0" id={stageGroupId(plan.stage.id)} key={plan.stage.id}>
            <Collapsible onOpenChange={(next) => onOpenChange(plan.stage.id, next)} open={open}>
              <CollapsibleTrigger className="group/trigger flex min-h-14 w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left outline-none transition-colors duration-150 hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:bg-accent/60">
                <StageMarker plan={plan} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span
                    className={cn(
                      "truncate font-medium text-[15px] leading-6",
                      done ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {plan.stage.name}
                  </span>
                  <span className="nums text-[13px] text-muted-foreground leading-5">
                    {done
                      ? `Done · ${plan.tasks.length} of ${plan.tasks.length}`
                      : plan.done > 0
                        ? `${plan.done} of ${plan.tasks.length} ticked early`
                        : `Up next · ${plan.tasks.length} ${plan.tasks.length === 1 ? "task" : "tasks"}`}
                  </span>
                </span>
                <ChevronDownIcon
                  aria-hidden="true"
                  className="size-4.5 shrink-0 text-muted-foreground/72 transition-transform duration-200 ease-(--ease-out-quint) group-data-panel-open/trigger:rotate-180"
                />
              </CollapsibleTrigger>
              <CollapsiblePanel className="ease-(--ease-out-quint)">
                <ul className="divide-y border-t bg-muted/32 dark:bg-muted/16">
                  {plan.tasks.map((task) => (
                    <li key={task.id}>
                      <TaskCheck className="ps-14" disabled={!editable} onToggle={onToggle} task={task} />
                    </li>
                  ))}
                </ul>
              </CollapsiblePanel>
            </Collapsible>
          </li>
        );
      })}
    </ul>
  );
}

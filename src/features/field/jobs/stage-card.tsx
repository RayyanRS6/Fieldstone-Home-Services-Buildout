import { CircleCheckIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { JobTask } from "@/types";
import type { StagePlan } from "./job-model";
import { TaskCheck } from "./task-check";

export interface StageCardProps {
  plan: StagePlan;
  /** How many stages the job has. */
  total: number;
  editable: boolean;
  onToggle: (task: JobTask) => void;
  /** The stage was just finished: say so, and name the next one. */
  completed?: { next: string | undefined };
  /** A quiet line under the tasks, e.g. why they can't be ticked right now. */
  hint?: ReactNode;
}

/** The stage being worked: its name, what it is for, and its tasks as big checkboxes. */
export function StageCard({ plan, total, editable, onToggle, completed, hint }: StageCardProps): ReactElement {
  return (
    <div className="animate-enter overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-xs/5">
      <div className="flex items-start gap-3 px-4 pt-4 pb-3.5">
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="nums font-medium text-[13px] text-muted-foreground leading-5">
            Stage {plan.step} of {total}
          </p>
          <h3 className="text-pretty font-semibold text-[17px] leading-6 tracking-tight">{plan.stage.name}</h3>
          <p className="mt-0.5 text-pretty text-muted-foreground text-sm leading-5">{plan.stage.description}</p>
        </div>
        <span
          className={cn(
            "nums mt-0.5 shrink-0 rounded-full px-2 py-0.5 font-medium text-xs leading-5 transition-colors duration-200",
            completed ? "bg-success/8 text-success-foreground dark:bg-success/16" : "bg-muted text-foreground",
          )}
        >
          {plan.done} of {plan.tasks.length}
        </span>
      </div>

      {completed && (
        <div
          className="flex animate-pop items-center gap-3 border-t bg-success/8 px-4 py-3 dark:bg-success/16"
          role="status"
        >
          <CircleCheckIcon aria-hidden="true" className="size-5 shrink-0 text-success-foreground" />
          <p className="min-w-0 flex-1 text-pretty text-sm leading-5">
            <span className="font-semibold">Stage complete.</span>{" "}
            <span className="text-muted-foreground">
              {completed.next ? `Up next: ${completed.next}` : "That was the last one — every task is ticked."}
            </span>
          </p>
        </div>
      )}

      <ul className="divide-y border-t">
        {plan.tasks.map((task) => (
          <li key={task.id}>
            <TaskCheck disabled={!editable} onToggle={onToggle} task={task} />
          </li>
        ))}
      </ul>

      {hint && <p className="border-t px-4 py-3 text-pretty text-[13px] text-muted-foreground leading-5">{hint}</p>}
    </div>
  );
}

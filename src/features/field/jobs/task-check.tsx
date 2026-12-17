import { CheckIcon } from "lucide-react";
import type { ReactElement } from "react";
import { CheckboxPrimitive } from "@/components/ui/checkbox";
import { dateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useLookups } from "@/store";
import type { JobTask } from "@/types";

export interface TaskCheckProps {
  task: JobTask;
  onToggle: (task: JobTask) => void;
  disabled?: boolean;
  className?: string;
}

/**
 * One workflow task as a thumb-sized checkbox row: the whole row toggles, and
 * a ticked task says who ticked it and when.
 *
 * @example
 * <TaskCheck task={task} onToggle={(t) => actions.toggleJobTask(job.id, t.id)} />
 */
export function TaskCheck({ task, onToggle, disabled = false, className }: TaskCheckProps): ReactElement {
  const lookups = useLookups();
  const by = lookups.member(task.doneById);

  return (
    <label
      className={cn(
        "group/task flex min-h-14 items-start gap-3.5 px-4 py-3 outline-none transition-colors duration-150 ease-(--ease-out-quint)",
        disabled ? "cursor-default" : "cursor-pointer hover:bg-accent/40 active:bg-accent/60",
        className,
      )}
      data-done={task.done || undefined}
    >
      <CheckboxPrimitive.Root
        checked={task.done}
        className="relative mt-px inline-flex size-6 shrink-0 items-center justify-center rounded-lg border border-input bg-background shadow-xs/5 outline-none transition-[background-color,border-color,scale] duration-150 ease-(--ease-out-quint) focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background group-active/task:scale-92 data-checked:border-foreground data-checked:bg-foreground data-disabled:opacity-64 dark:bg-input/32 dark:data-checked:bg-foreground"
        disabled={disabled}
        onCheckedChange={() => onToggle(task)}
      >
        <CheckboxPrimitive.Indicator className="flex text-background data-unchecked:hidden data-checked:animate-pop">
          <CheckIcon aria-hidden="true" className="size-4" strokeWidth={3} />
        </CheckboxPrimitive.Indicator>
      </CheckboxPrimitive.Root>
      <span className="flex min-w-0 flex-1 flex-col">
        <span
          className={cn(
            "text-pretty text-[15px] leading-6 transition-colors duration-150",
            task.done ? "text-muted-foreground" : "text-foreground",
          )}
        >
          {task.label}
        </span>
        {task.done && (by || task.doneAt) && (
          <span className="nums text-[13px] text-muted-foreground/80 leading-5">
            {[by?.name, task.doneAt ? dateTime(task.doneAt) : undefined].filter(Boolean).join(" · ")}
          </span>
        )}
      </span>
    </label>
  );
}

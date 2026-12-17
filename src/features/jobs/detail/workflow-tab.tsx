import { CheckIcon, ChevronDownIcon, LockIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ReactElement, useId, useState } from "react";
import { SectionCard } from "@/components/shared/section-card";
import { Checkbox } from "@/components/ui/checkbox";
import { MODULE_BY_ID } from "@/data/modules";
import { dateTime, firstName, number, plural, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useLookups, useWorkspaceActions } from "@/store";
import type { Job, JobTask } from "@/types";
import type { JobRow } from "../lib/rows";
import type { JobStage } from "../lib/workflow";

const EASE_OUT_QUINT = [0.22, 1, 0.36, 1] as const;

/** One thin segment per stage: done, the one under way (filling in the brand colour), and what is ahead. */
function StageMap({ stages }: { stages: JobStage[] }): ReactElement {
  return (
    <div aria-hidden="true" className="flex gap-1">
      {stages.map((item) => {
        const fill = item.tasks.length > 0 ? item.doneCount / item.tasks.length : item.state === "done" ? 1 : 0;
        return (
          <div
            className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-foreground/8"
            key={item.stage.id}
            title={item.stage.name}
          >
            <div
              className={cn(
                "h-full rounded-full transition-[width] duration-500 ease-(--ease-out-quint) motion-reduce:transition-none",
                item.state === "current" ? "bg-brand" : "bg-foreground/72",
              )}
              style={{ width: `${Math.round(fill * 100)}%` }}
            />
          </div>
        );
      })}
    </div>
  );
}

function StageNode({ item, index }: { item: JobStage; index: number }): ReactElement {
  if (item.state === "done") {
    return (
      <motion.span
        animate={{ scale: 1 }}
        className="flex size-7 items-center justify-center rounded-full bg-foreground text-background"
        initial={{ scale: 0.6 }}
        key="done"
        transition={{ duration: 0.25, ease: EASE_OUT_QUINT }}
      >
        <CheckIcon aria-hidden="true" className="size-3.5" strokeWidth={3} />
      </motion.span>
    );
  }
  if (item.state === "current") {
    return (
      <span className="relative flex size-7 items-center justify-center rounded-full bg-card ring-2 ring-brand">
        <span className="size-2 rounded-full bg-brand" />
      </span>
    );
  }
  return (
    <span className="nums flex size-7 items-center justify-center rounded-full border bg-card font-medium text-muted-foreground text-xs">
      {index + 1}
    </span>
  );
}

function TaskRow({
  task,
  job,
  locked,
}: {
  task: JobTask;
  job: Job;
  locked: boolean;
}): ReactElement {
  const actions = useWorkspaceActions();
  const lookups = useLookups();
  const by = lookups.member(task.doneById);
  return (
    <li>
      <label
        className={cn(
          "group flex min-h-11 items-start gap-3 rounded-lg px-2 py-2 transition-colors duration-150 sm:min-h-9",
          locked ? "cursor-default" : "cursor-pointer hover:bg-accent/60",
        )}
      >
        <Checkbox
          checked={task.done}
          className="mt-0.5"
          data-testid="job-task"
          disabled={locked}
          onCheckedChange={() => actions.toggleJobTask(job.id, task.id)}
        />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
          <span
            className={cn(
              "text-pretty text-sm leading-5 transition-colors duration-150",
              task.done && "text-muted-foreground line-through decoration-muted-foreground/40",
            )}
          >
            {task.label}
          </span>
          {task.done && task.doneAt && (
            <span className="nums shrink-0 text-muted-foreground text-xs leading-5">
              {by ? `${firstName(by.name)} · ` : ""}
              {dateTime(task.doneAt)}
            </span>
          )}
        </span>
      </label>
    </li>
  );
}

function stateLabel(item: JobStage, completedBy: string | undefined): string {
  if (item.state === "done") {
    const when = item.completedAt ? `Done ${shortDate(item.completedAt)}` : "Done";
    return completedBy ? `${when} · ${completedBy}` : when;
  }
  if (item.tasks.length === 0) return item.state === "current" ? "Under way" : "Up next";
  if (item.state === "current") return `${number(item.doneCount)} of ${number(item.tasks.length)} done`;
  return plural(item.tasks.length, "task");
}

function StageItem({
  item,
  index,
  last,
  open,
  onToggle,
  job,
  locked,
}: {
  item: JobStage;
  index: number;
  last: boolean;
  open: boolean;
  onToggle: () => void;
  job: Job;
  locked: boolean;
}): ReactElement {
  const lookups = useLookups();
  const panelId = useId();
  const closer = lookups.member(item.completedById);
  const label = stateLabel(item, closer ? firstName(closer.name) : undefined);
  const expandable = item.tasks.length > 0 || item.stage.description !== "";

  return (
    <li className="relative flex gap-4" data-state={item.state} data-testid="workflow-stage">
      {/* The rail: a node per stage, joined by a line that darkens behind finished stages. */}
      <div className="flex flex-col items-center">
        <StageNode index={index} item={item} />
        {!last && (
          <span
            aria-hidden="true"
            className={cn(
              "my-1 w-px flex-1 transition-colors duration-300",
              item.state === "done" ? "bg-foreground/40" : "bg-border",
            )}
          />
        )}
      </div>

      <div className={cn("min-w-0 flex-1", last ? "pb-1" : "pb-5")}>
        <button
          aria-controls={panelId}
          aria-expanded={open}
          className="group -mx-2 -mt-0.5 flex w-[calc(100%+1rem)] min-w-0 items-center gap-3 rounded-lg px-2 py-1 text-left outline-none transition-colors duration-150 hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:hover:bg-transparent"
          disabled={!expandable}
          onClick={onToggle}
          type="button"
        >
          <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-baseline sm:gap-3">
            <span
              className={cn(
                "truncate font-medium text-sm leading-6",
                item.state === "upcoming" && "text-muted-foreground",
              )}
            >
              {item.stage.name}
            </span>
            <span
              className={cn(
                "nums truncate text-xs leading-5",
                item.state === "current" ? "font-medium text-brand" : "text-muted-foreground",
              )}
            >
              {label}
            </span>
          </span>
          {expandable && (
            <ChevronDownIcon
              aria-hidden="true"
              className={cn(
                "size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-(--ease-out-quint)",
                open && "rotate-180",
              )}
            />
          )}
        </button>

        <AnimatePresence initial={false}>
          {open && (
            <motion.div
              animate={{ height: "auto", opacity: 1 }}
              className="overflow-hidden"
              exit={{ height: 0, opacity: 0 }}
              id={panelId}
              initial={{ height: 0, opacity: 0 }}
              key="panel"
              transition={{ duration: 0.22, ease: EASE_OUT_QUINT }}
            >
              <div className="pt-1">
                {item.stage.description && (
                  <p className="text-pretty text-[13px] text-muted-foreground leading-5">{item.stage.description}</p>
                )}
                {item.tasks.length > 0 && (
                  <ul className="-mx-2 mt-2 flex flex-col">
                    {item.tasks.map((task) => (
                      <TaskRow job={job} key={task.id} locked={locked} task={task} />
                    ))}
                  </ul>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </li>
  );
}

/**
 * The industry's workflow for this job as a vertical stepper. Ticking a task
 * updates progress and moves the job to its next stage; the stage under way
 * opens by itself, finished ones fold away (and open again on a click).
 */
export function WorkflowTab({ row }: { row: JobRow }): ReactElement {
  const { job, workflow } = row;
  const trade = MODULE_BY_ID[job.moduleId].name;
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const locked = job.status === "invoiced" || job.status === "cancelled";

  const description = locked
    ? `${trade} workflow · locked once a job is ${job.status === "invoiced" ? "invoiced" : "cancelled"}`
    : workflow.totalTasks > 0
      ? `${trade} workflow · ${number(workflow.doneTasks)} of ${plural(workflow.totalTasks, "task")} done`
      : `${trade} workflow`;

  return (
    <SectionCard
      action={
        locked ? (
          <span className="inline-flex items-center gap-1.5 text-muted-foreground text-xs">
            <LockIcon aria-hidden="true" className="size-3.5" />
            Read-only
          </span>
        ) : undefined
      }
      contentClassName="flex flex-col gap-5"
      description={description}
      title="Workflow"
    >
      <StageMap stages={workflow.stages} />
      <ol className="flex flex-col">
        {workflow.stages.map((item, index) => (
          <StageItem
            index={index}
            item={item}
            job={job}
            key={item.stage.id}
            last={index === workflow.stages.length - 1}
            locked={locked}
            onToggle={() =>
              setToggled((previous) => ({
                ...previous,
                [item.stage.id]: !(previous[item.stage.id] ?? item.state === "current"),
              }))
            }
            open={toggled[item.stage.id] ?? item.state === "current"}
          />
        ))}
      </ol>
    </SectionCard>
  );
}

import { CircleCheckIcon, ListChecksIcon } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { type ReactElement, useEffect, useState } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { FieldSection, useFieldActions } from "@/components/shell/field-screen";
import { shortDate } from "@/lib/format";
import type { Job, JobTask } from "@/types";
import { canWorkTasks, type JobPlan, stageGroupId } from "./job-model";
import { StageCard } from "./stage-card";
import { StageGroups } from "./stage-groups";
import { WorkflowStepper } from "./workflow-stepper";

/** How long the "Stage complete" moment stays before the next stage takes the card. */
const CELEBRATE_MS = 1800;

function hintFor(job: Job): string | undefined {
  if (job.status === "on_hold") return "This job is paused. Resume it to keep ticking tasks.";
  if (job.status === "cancelled") return "This job was cancelled.";
  return undefined;
}

function AllDone({ job }: { job: Job }): ReactElement {
  const closed = job.status === "completed" || job.status === "invoiced";
  return (
    <div className="flex animate-enter items-start gap-3 rounded-2xl border bg-card p-4 text-card-foreground shadow-xs/5">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-success/8 text-success-foreground dark:bg-success/16">
        <CircleCheckIcon aria-hidden="true" className="size-5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="font-semibold text-[15px] leading-6">{closed ? "Every stage done" : "Every task is ticked"}</p>
        <p className="text-pretty text-muted-foreground text-sm leading-5">
          {closed
            ? `Completed ${job.completedAt ? shortDate(job.completedAt) : ""}${job.status === "invoiced" ? " and invoiced" : ""}.`
            : "Walk the customer through the work, then complete the job below."}
        </p>
      </div>
    </div>
  );
}

export interface WorkflowSectionProps {
  job: Job;
  plan: JobPlan;
}

/**
 * The trade's workflow for this job: a stepper, the current stage's tasks as
 * big checkboxes (with a short "Stage complete" moment when its last task is
 * ticked), and the other stages folded away below.
 */
export function WorkflowSection({ job, plan }: WorkflowSectionProps): ReactElement {
  const actions = useFieldActions();
  const reduceMotion = useReducedMotion();
  const editable = canWorkTasks(job.status);
  const [celebrating, setCelebrating] = useState<string | null>(null);
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(() => new Set());

  useEffect(() => {
    if (!celebrating) return;
    const timer = window.setTimeout(() => setCelebrating(null), CELEBRATE_MS);
    return () => window.clearTimeout(timer);
  }, [celebrating]);

  const celebrated = celebrating ? plan.stages.find((stage) => stage.stage.id === celebrating) : undefined;
  // The celebration ends early if the stage is reopened.
  const shown = celebrated?.state === "done" ? celebrated : plan.current;
  const others = plan.stages.filter((stage) => stage !== shown && stage !== plan.current);

  const toggle = (task: JobTask): void => {
    const stage = plan.stages.find((candidate) => candidate.stage.id === task.stageId);
    const finishesCurrent =
      !task.done && stage !== undefined && stage === plan.current && stage.done === stage.tasks.length - 1;
    actions.toggleJobTask(job.id, task.id);
    setCelebrating(finishesCurrent ? task.stageId : null);
  };

  const setOpen = (stageId: string, open: boolean): void =>
    setOpenIds((current) => {
      const next = new Set(current);
      if (open) next.add(stageId);
      else next.delete(stageId);
      return next;
    });

  const select = (stageId: string): void => {
    const behavior: ScrollBehavior = reduceMotion ? "instant" : "smooth";
    if (stageId === shown?.stage.id) {
      document.getElementById("current-stage")?.scrollIntoView({ behavior, block: "nearest" });
      return;
    }
    setOpen(stageId, true);
    // After the panel has started to open, bring the group into view.
    window.requestAnimationFrame(() =>
      document.getElementById(stageGroupId(stageId))?.scrollIntoView({ behavior, block: "nearest" }),
    );
  };

  if (plan.stages.length === 0) {
    return (
      <FieldSection title="Workflow">
        <EmptyState
          compact
          description="This trade has no workflow set up. The office tracks this job's progress."
          icon={ListChecksIcon}
          title="No workflow for this job"
        />
      </FieldSection>
    );
  }

  const next = plan.current && plan.current !== shown ? plan.current.stage.name : undefined;

  return (
    <FieldSection
      action={
        plan.totalTasks > 0 ? (
          <span className="nums">
            {plan.doneTasks} of {plan.totalTasks} tasks
          </span>
        ) : undefined
      }
      title="Workflow"
    >
      <WorkflowStepper focusId={(plan.current ?? shown)?.stage.id} onSelect={select} stages={plan.stages} />

      {plan.totalTasks === 0 ? (
        <p className="rounded-2xl border border-dashed px-4 py-5 text-center text-pretty text-muted-foreground text-sm">
          No checklist on this job — the office keeps its stage up to date.
        </p>
      ) : (
        <>
          <div className="scroll-mt-20" id="current-stage">
            {shown ? (
              <StageCard
                completed={shown === celebrated ? { next } : undefined}
                editable={editable}
                hint={hintFor(job)}
                key={shown.stage.id}
                onToggle={toggle}
                plan={shown}
                total={plan.stages.length}
              />
            ) : (
              <AllDone job={job} />
            )}
          </div>

          {others.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="px-1 font-medium text-[13px] text-muted-foreground">
                {shown ? "Other stages" : "Stages"}
              </p>
              <StageGroups
                editable={editable}
                onOpenChange={setOpen}
                onToggle={toggle}
                openIds={openIds}
                stages={others}
              />
            </div>
          )}
        </>
      )}
    </FieldSection>
  );
}

/**
 * A job's own slice of its industry workflow: the module's stages that carry
 * tasks for this job, each marked done / current / upcoming. Mirrors the store
 * (`toggleJobTask`): the current stage is the first one with an open task.
 */
import { MODULE_BY_ID } from "@/data/modules";
import type { Job, JobTask, WorkflowStage } from "@/types";
import { isFinished } from "./job-math";

export type StageState = "done" | "current" | "upcoming";

export interface JobStage {
  stage: WorkflowStage;
  tasks: JobTask[];
  doneCount: number;
  state: StageState;
  /** When the stage's last task was ticked, once every task is done. */
  completedAt?: string;
  completedById?: string;
}

export interface JobWorkflow {
  stages: JobStage[];
  /** Index into `stages` of the stage in progress; -1 once everything is done. */
  currentIndex: number;
  doneTasks: number;
  totalTasks: number;
}

function lastDone(tasks: JobTask[]): JobTask | undefined {
  let latest: JobTask | undefined;
  for (const task of tasks) {
    if (task.doneAt && (!latest?.doneAt || task.doneAt > latest.doneAt)) latest = task;
  }
  return latest;
}

export function jobWorkflow(job: Job): JobWorkflow {
  const workflow = MODULE_BY_ID[job.moduleId].workflow;
  const grouped = workflow
    .map((stage) => ({ stage, tasks: job.tasks.filter((task) => task.stageId === stage.id) }))
    .filter((group) => group.tasks.length > 0);

  // A job planned without tasks still walks the workflow, by its stage index.
  if (grouped.length === 0) {
    const finished = isFinished(job.status);
    const currentIndex = finished ? -1 : Math.min(job.stageIndex, workflow.length - 1);
    return {
      stages: workflow.map((stage, index) => ({
        stage,
        tasks: [],
        doneCount: 0,
        state: finished || index < currentIndex ? "done" : index === currentIndex ? "current" : "upcoming",
      })),
      currentIndex,
      doneTasks: 0,
      totalTasks: 0,
    };
  }

  const currentIndex = grouped.findIndex((group) => group.tasks.some((task) => !task.done));
  let doneTasks = 0;
  const stages = grouped.map((group, index): JobStage => {
    const doneCount = group.tasks.filter((task) => task.done).length;
    doneTasks += doneCount;
    const state: StageState =
      currentIndex === -1 || index < currentIndex ? "done" : index === currentIndex ? "current" : "upcoming";
    const closing = state === "done" ? lastDone(group.tasks) : undefined;
    return {
      stage: group.stage,
      tasks: group.tasks,
      doneCount,
      state,
      completedAt: closing?.doneAt,
      completedById: closing?.doneById,
    };
  });

  return { stages, currentIndex, doneTasks, totalTasks: job.tasks.length };
}

/** The stage a job is in, for cards and table cells ("Rough-in"); the last stage once all work is done. */
export function currentStage(workflow: JobWorkflow): JobStage | undefined {
  return workflow.currentIndex === -1 ? workflow.stages.at(-1) : workflow.stages[workflow.currentIndex];
}

/**
 * How a job reads in the technician app: its own slice of the trade's
 * workflow (stages without tasks are left out), where it stands, and what is
 * on the schedule for it today. Pure functions — the job screen memoises them.
 */
import { isSameDay } from "date-fns";
import { MODULE_BY_ID } from "@/data/modules";
import type { Appointment, Job, JobNote, JobStatus, JobTask, SyncEvent, WorkflowStage } from "@/types";

export type StageState = "done" | "current" | "upcoming";

export interface StagePlan {
  stage: WorkflowStage;
  /** 1-based position among the job's own stages. */
  step: number;
  tasks: JobTask[];
  done: number;
  state: StageState;
}

export interface JobPlan {
  stages: StagePlan[];
  /** The stage being worked: the first one with an open task. Undefined once every task is ticked. */
  current: StagePlan | undefined;
  doneTasks: number;
  totalTasks: number;
  /** 0–100 */
  progress: number;
}

/** DOM id of a stage's group on the job screen, so the stepper can scroll to it. */
export function stageGroupId(stageId: string): string {
  return `stage-${stageId}`;
}

/** Statuses a technician can no longer change from the field. */
export const CLOSED_JOB_STATUSES: ReadonlySet<JobStatus> = new Set(["completed", "invoiced", "cancelled"]);

/** Tasks can be ticked while the job is planned or under way — not while it is paused or closed. */
export function canWorkTasks(status: JobStatus): boolean {
  return status === "scheduled" || status === "in_progress";
}

function stateOf(tasks: readonly JobTask[], index: number, currentIndex: number): StageState {
  if (tasks.length > 0 && tasks.every((task) => task.done)) return "done";
  return index === currentIndex ? "current" : "upcoming";
}

/**
 * The job's workflow: the trade's stages that have tasks on this job, in
 * order. A job without tasks falls back to the whole workflow and its stored
 * stage index.
 */
export function planJob(job: Job): JobPlan {
  const workflow = MODULE_BY_ID[job.moduleId]?.workflow ?? [];
  const groups = workflow
    .map((stage) => ({ stage, tasks: job.tasks.filter((task) => task.stageId === stage.id) }))
    .filter((group) => group.tasks.length > 0);

  if (groups.length === 0) {
    const finished = CLOSED_JOB_STATUSES.has(job.status) && job.status !== "cancelled";
    const stages = workflow.map((stage, index): StagePlan => {
      const state: StageState =
        finished || index < job.stageIndex ? "done" : index === job.stageIndex ? "current" : "upcoming";
      return { stage, step: index + 1, tasks: [], done: 0, state };
    });
    return {
      stages,
      current: stages.find((stage) => stage.state === "current"),
      doneTasks: 0,
      totalTasks: 0,
      progress: Math.min(100, Math.max(0, job.progress)),
    };
  }

  const currentIndex = groups.findIndex((group) => group.tasks.some((task) => !task.done));
  const stages = groups.map(
    (group, index): StagePlan => ({
      stage: group.stage,
      step: index + 1,
      tasks: group.tasks,
      done: group.tasks.filter((task) => task.done).length,
      state: stateOf(group.tasks, index, currentIndex),
    }),
  );
  const doneTasks = stages.reduce((sum, stage) => sum + stage.done, 0);
  const totalTasks = job.tasks.length;
  return {
    stages,
    current: currentIndex === -1 ? undefined : stages[currentIndex],
    doneTasks,
    totalTasks,
    progress: totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0,
  };
}

/**
 * The crew day on the schedule for this job today, if any (called-off days left
 * out). A follow-up visit about the job is not a crew day: it has its own screen.
 */
export function todaysStop(appointments: readonly Appointment[], jobId: string, now: Date): Appointment | undefined {
  return appointments
    .filter((a) => a.jobId === jobId && a.type === "job" && a.status !== "cancelled" && isSameDay(new Date(a.start), now))
    .toSorted((a, b) => a.start.localeCompare(b.start))[0];
}

/** Lead tech first, then the rest of the crew, each once. */
export function crewIds(job: Pick<Job, "leadTechId" | "crewIds">): string[] {
  return [...new Set([job.leadTechId, ...job.crewIds].filter(Boolean))];
}

/** Newest first, whatever order they were stored in. */
export function newestFirst<T extends { at: string }>(items: readonly T[]): T[] {
  return items.toSorted((a, b) => b.at.localeCompare(a.at));
}

/** Why the job is paused: the latest issue flagged on it. */
export function holdReason(notes: readonly JobNote[]): JobNote | undefined {
  return newestFirst(notes).find((note) => note.kind === "issue");
}

/** Sync events recorded since a moment, oldest first — what one action set off. */
export function eventsSince(events: readonly SyncEvent[], since: string): SyncEvent[] {
  return events.filter((event) => event.at >= since).toReversed();
}

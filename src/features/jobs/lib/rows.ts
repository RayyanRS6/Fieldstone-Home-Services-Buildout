/**
 * Jobs as list rows: each job with what every view prints about it (customer,
 * crew, money, workflow position), plus the list-level stats and the board's
 * column order. Pure — the page memoises them.
 */
import { addDays, endOfWeek, startOfDay, subDays } from "date-fns";
import type { Lookups } from "@/store";
import type { Job, JobStatus, TeamMember } from "@/types";
import { isActive, isFinished, type JobMoney, jobMoney } from "./job-math";
import { currentStage, type JobStage, type JobWorkflow, jobWorkflow } from "./workflow";

export interface JobRow {
  job: Job;
  customerName: string;
  leadTech: TeamMember | undefined;
  /** Lead tech first, then the rest of the crew. */
  crew: TeamMember[];
  money: JobMoney;
  workflow: JobWorkflow;
  stage: JobStage | undefined;
  /** Lower-cased number, title and customer for the search box. */
  haystack: string;
}

export function buildJobRows(jobs: readonly Job[], lookups: Lookups): JobRow[] {
  return jobs.map((job) => {
    const customerName = lookups.customer(job.customerId)?.name ?? "Customer";
    const leadTech = lookups.member(job.leadTechId);
    const others = job.crewIds.filter((id) => id !== job.leadTechId).flatMap((id) => lookups.member(id) ?? []);
    const workflow = jobWorkflow(job);
    return {
      job,
      customerName,
      leadTech,
      crew: leadTech ? [leadTech, ...others] : others,
      money: jobMoney(job),
      workflow,
      stage: currentStage(workflow),
      haystack: `${job.number} ${job.title} ${customerName}`.toLowerCase(),
    };
  });
}

/* ── board order ───────────────────────────────────────────────────────── */

const time = (iso: string | undefined, fallback: number): number => (iso ? Date.parse(iso) : fallback);

/**
 * How each column reads: upcoming work by start date, work under way by when
 * it is due, finished work newest first (a job finishing right now goes on top).
 */
export function sortColumn(status: JobStatus, rows: JobRow[], now: number): JobRow[] {
  const sorted = [...rows];
  if (status === "scheduled") {
    sorted.sort((a, b) => time(a.job.scheduledStart, now) - time(b.job.scheduledStart, now));
  } else if (status === "completed" || status === "invoiced") {
    sorted.sort((a, b) => time(b.job.completedAt, now) - time(a.job.completedAt, now));
  } else {
    sorted.sort((a, b) => time(a.job.scheduledEnd, now) - time(b.job.scheduledEnd, now));
  }
  return sorted;
}

/* ── stats ─────────────────────────────────────────────────────────────── */

/** Finished work counts toward margins and budget health for this long. */
export const RECENT_DAYS = 60;

export interface JobStats {
  counts: Record<JobStatus, number>;
  active: number;
  /** Contract value of the active jobs. */
  activeValue: number;
  /** Active jobs due to wrap up between today and the end of this week (Sunday). */
  dueThisWeek: number;
  /** Active jobs already past their scheduled end. */
  overdue: number;
  weekEnd: Date;
  /** Active jobs plus jobs finished in the last 60 days — what budget health is measured over. */
  measured: number;
  /** The measured jobs whose costs ran past budget. */
  overBudget: number;
  overBudgetAmount: number;
  /** Revenue-weighted gross margin of jobs finished in the last 60 days. */
  margin: number | undefined;
  marginJobs: number;
  marginProfit: number;
}

export function jobStats(rows: readonly JobRow[], now: Date): JobStats {
  const counts: Record<JobStatus, number> = {
    scheduled: 0,
    in_progress: 0,
    on_hold: 0,
    completed: 0,
    invoiced: 0,
    cancelled: 0,
  };
  const today = startOfDay(now).getTime();
  const weekEnd = endOfWeek(now, { weekStartsOn: 1 });
  const recentFrom = subDays(startOfDay(now), RECENT_DAYS).getTime();
  const weekLimit = addDays(startOfDay(weekEnd), 1).getTime();

  let active = 0;
  let activeValue = 0;
  let dueThisWeek = 0;
  let overdue = 0;
  let measured = 0;
  let overBudget = 0;
  let overBudgetAmount = 0;
  let revenue = 0;
  let profit = 0;
  let marginJobs = 0;

  for (const { job, money } of rows) {
    counts[job.status] += 1;
    const open = isActive(job.status);
    const recent = isFinished(job.status) && job.completedAt !== undefined && Date.parse(job.completedAt) >= recentFrom;
    if (open) {
      active += 1;
      activeValue += job.revenue;
      const end = Date.parse(job.scheduledEnd);
      if (end < today) overdue += 1;
      else if (end < weekLimit) dueThisWeek += 1;
    }
    if (open || recent) measured += 1;
    if ((open || recent) && money.overBudget) {
      overBudget += 1;
      overBudgetAmount += money.variance;
    }
    if (recent && job.revenue > 0) {
      marginJobs += 1;
      revenue += job.revenue;
      profit += money.profit;
    }
  }

  return {
    counts,
    active,
    activeValue,
    dueThisWeek,
    overdue,
    weekEnd,
    measured,
    overBudget,
    overBudgetAmount,
    margin: revenue > 0 ? profit / revenue : undefined,
    marginJobs,
    marginProfit: profit,
  };
}

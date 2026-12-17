/**
 * Pure job arithmetic shared by the board, the table and the job page: totals,
 * profit, margin and budget health. Every ratio is guarded, so a job with no
 * contract value or no budget never prints NaN.
 */
import type { Tone } from "@/data/labels";
import type { Job, JobCosts, JobStatus } from "@/types";

export type CostBucket = keyof JobCosts;

/** Budget buckets in the order the estimate lists them. */
export const COST_BUCKETS: readonly CostBucket[] = ["labor", "materials", "subcontractors", "other"];

export const COST_BUCKET_LABEL: Record<CostBucket, string> = {
  labor: "Labor",
  materials: "Materials",
  subcontractors: "Subcontractors",
  other: "Other",
};

/** Statuses of work that is still open, in board order. */
export const ACTIVE_STATUSES: readonly JobStatus[] = ["scheduled", "in_progress", "on_hold"];

/** The board's columns, left to right. Cancelled work never sits on the board. */
export const BOARD_STATUSES: readonly JobStatus[] = ["scheduled", "in_progress", "on_hold", "completed", "invoiced"];

export function isActive(status: JobStatus): boolean {
  return ACTIVE_STATUSES.includes(status);
}

export function isFinished(status: JobStatus): boolean {
  return status === "completed" || status === "invoiced";
}

export function sumCosts(costs: JobCosts): number {
  return costs.labor + costs.materials + costs.subcontractors + costs.other;
}

export interface JobMoney {
  revenue: number;
  /** Actual costs to date. */
  cost: number;
  /** Budgeted costs from the estimate. */
  budget: number;
  /** Revenue − cost to date. */
  profit: number;
  /** Profit ÷ revenue, undefined while the job has no contract value. */
  margin: number | undefined;
  /** The margin the estimate planned for: (revenue − budget) ÷ revenue. */
  plannedMargin: number | undefined;
  /**
   * Where the margin lands if the rest of the budget gets spent — (revenue −
   * the larger of cost to date and budget) ÷ revenue. The honest number for
   * work under way, where cost to date is still incomplete.
   */
  projectedMargin: number | undefined;
  /** Cost to date − budget; positive means over. */
  variance: number;
  overBudget: boolean;
  /** Share of the budget spent so far (0 when there is no budget). */
  budgetUsed: number;
}

export function jobMoney(job: Job): JobMoney {
  const cost = sumCosts(job.costs);
  const budget = sumCosts(job.budget);
  const revenue = job.revenue;
  const profit = revenue - cost;
  return {
    revenue,
    cost,
    budget,
    profit,
    margin: revenue > 0 ? profit / revenue : undefined,
    plannedMargin: revenue > 0 ? (revenue - budget) / revenue : undefined,
    projectedMargin: revenue > 0 && (budget > 0 || cost > 0) ? (revenue - Math.max(cost, budget)) / revenue : undefined,
    variance: cost - budget,
    overBudget: budget > 0 && cost > budget,
    budgetUsed: budget > 0 ? cost / budget : 0,
  };
}

export interface ShownMargin {
  value: number | undefined;
  /** Finished work shows what it earned; open work shows where it is heading. */
  basis: "actual" | "projected";
}

export function shownMargin(job: Job, m: JobMoney): ShownMargin {
  return isFinished(job.status) || job.status === "cancelled"
    ? { value: m.margin, basis: "actual" }
    : { value: m.projectedMargin, basis: "projected" };
}

/**
 * How a margin reads at a glance. Home-services work plans for roughly 40–50%
 * gross margin: under a quarter is thin, below zero lost money.
 */
export function marginTone(margin: number | undefined): Tone {
  if (margin === undefined) return "neutral";
  if (margin < 0) return "error";
  if (margin < 0.25) return "warning";
  if (margin >= 0.4) return "success";
  return "neutral";
}

/** Text colour for a toned figure (neutral stays foreground). */
export const TONE_TEXT: Record<Tone, string> = {
  neutral: "text-foreground",
  info: "text-info-foreground",
  success: "text-success-foreground",
  warning: "text-warning-foreground",
  error: "text-destructive-foreground",
  brand: "text-brand",
};

/**
 * Finance's own label maps — the enums `@/data/labels` does not cover — and
 * the margin thresholds every margin on the page is toned by.
 */
import type { DateRangePreset } from "@/components/shared/date-range";
import { EXPENSE_CATEGORY, type Tone } from "@/data/labels";
import type { Expense, ExpenseCategory, JobCosts } from "@/types";

/** The period inside a sentence: "Nothing was logged {in the last 30 days}." */
export const PERIOD_PHRASE: Record<DateRangePreset, string> = {
  today: "today",
  "7d": "in the last 7 days",
  "30d": "in the last 30 days",
  month: "this month",
  quarter: "this quarter",
  year: "this year",
};

export type PaymentMethod = Expense["paymentMethod"];

/** The order the expense form offers them in; labels come from `PAYMENT_METHOD` in `@/data/labels`. */
export const PAYMENT_METHODS: readonly PaymentMethod[] = ["card", "ach", "check", "cash"];

/**
 * A job cost goes into the work itself — field payroll, materials,
 * subcontractors, or anything charged to one job; overhead keeps the business
 * running (rent, office payroll, trucks, marketing, insurance, software).
 */
export type ExpenseKind = "job" | "overhead";

export const EXPENSE_KIND: Record<ExpenseKind, string> = {
  job: "Job cost",
  overhead: "Overhead",
};

export function kindOf(expense: Pick<Expense, "jobId" | "category">): ExpenseKind {
  return expense.jobId || EXPENSE_CATEGORY[expense.category].jobCost ? "job" : "overhead";
}

/** Where an expense that is not charged to one job went: into the work in general (payroll, a supplier statement) or overhead. */
export function unassignedLabel(category: ExpenseCategory): string {
  return EXPENSE_CATEGORY[category].jobCost ? "Across jobs" : "Overhead";
}

/** The four buckets a job's costs are kept in, in the order the cost bar draws them. */
export type CostPart = keyof JobCosts;

/** The bucket an expense lands in on its job — the same mapping the store books it with. */
export function costPartOf(category: ExpenseCategory): CostPart {
  if (category === "labor") return "labor";
  if (category === "materials") return "materials";
  if (category === "subcontractor") return "subcontractors";
  return "other";
}

export const COST_PARTS: readonly CostPart[] = ["labor", "materials", "subcontractors", "other"];

export const COST_PART: Record<CostPart, { label: string; short: string; color: string }> = {
  labor: { label: "Labor", short: "Labor", color: "var(--chart-4)" },
  materials: { label: "Materials", short: "Materials", color: "var(--chart-2)" },
  subcontractors: { label: "Subcontractors", short: "Subs", color: "var(--chart-5)" },
  other: { label: "Other", short: "Other", color: "var(--chart-3)" },
};

/** Healthy from 40%, worth watching from 25%, low below that. */
export const HEALTHY_MARGIN = 0.4;
export const WATCH_MARGIN = 0.25;

export type MarginHealth = "healthy" | "watch" | "low";

export const MARGIN_HEALTH: Record<MarginHealth, { label: string; tone: Tone; color: string }> = {
  healthy: { label: "Healthy", tone: "success", color: "var(--success)" },
  watch: { label: "Watch", tone: "warning", color: "var(--warning)" },
  low: { label: "Low", tone: "error", color: "var(--destructive)" },
};

export function marginHealth(margin: number): MarginHealth {
  if (margin >= HEALTHY_MARGIN) return "healthy";
  if (margin >= WATCH_MARGIN) return "watch";
  return "low";
}

/**
 * "Where the money goes": the period's expense total, split the way the
 * expense records split. The records are the recent working set, so their
 * proportions — not their sums — are applied to the period total from the
 * period engine. A period with no records of its own borrows the proportions
 * of every expense on record, and says so.
 */
import { EXPENSE_CATEGORY } from "@/data/labels";
import { kindOf } from "@/features/finance/labels";
import type { Expense, ExpenseCategory } from "@/types";
import { counts, expensesBetween } from "./expenses";

export interface SpendSlice {
  category: ExpenseCategory;
  label: string;
  /** Share of the period total, in dollars. */
  value: number;
  share: number;
  /** Job-cost categories go into the work; the rest is overhead. */
  jobCost: boolean;
}

/** Whose proportions the split uses: the period's own expenses, every expense on record, or none at all. */
export type SpendBasis = "period" | "all" | "none";

export interface SpendBreakdown {
  basis: SpendBasis;
  /** Largest first. */
  slices: SpendSlice[];
  total: number;
  /** What went into the work: field payroll, materials, subcontractors and anything charged to a job. */
  jobCosts: number;
  overhead: number;
  /** Job costs ÷ total; 0 with nothing to split. */
  jobShare: number;
}

function shares(records: readonly Expense[]): { byCategory: Map<ExpenseCategory, number>; job: number; sum: number } {
  const byCategory = new Map<ExpenseCategory, number>();
  let job = 0;
  let sum = 0;
  for (const expense of records) {
    byCategory.set(expense.category, (byCategory.get(expense.category) ?? 0) + expense.amount);
    if (kindOf(expense) === "job") job += expense.amount;
    sum += expense.amount;
  }
  return { byCategory, job, sum };
}

export function spendBreakdown(
  expenses: readonly Expense[],
  range: { start: Date; end: Date },
  periodCosts: number,
): SpendBreakdown {
  const inPeriod = expensesBetween(expenses, range.start, range.end).filter(counts);
  const basis: SpendBasis = inPeriod.length > 0 ? "period" : expenses.some(counts) ? "all" : "none";
  const records = basis === "period" ? inPeriod : expenses.filter(counts);
  const { byCategory, job, sum } = shares(records);
  const total = Math.max(0, periodCosts);

  if (sum <= 0) {
    return { basis: "none", slices: [], total, jobCosts: 0, overhead: total, jobShare: 0 };
  }

  const slices = [...byCategory.entries()]
    .filter(([, amount]) => amount > 0)
    .map(([category, amount]) => ({
      category,
      label: EXPENSE_CATEGORY[category].label,
      value: (total * amount) / sum,
      share: amount / sum,
      jobCost: EXPENSE_CATEGORY[category].jobCost,
    }))
    .toSorted((a, b) => b.share - a.share || a.label.localeCompare(b.label));

  const jobShare = job / sum;
  return { basis, slices, total, jobCosts: total * jobShare, overhead: total * (1 - jobShare), jobShare };
}

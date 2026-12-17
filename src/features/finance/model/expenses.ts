/**
 * The expense list: which records a period shows, the toolbar's filters, and
 * the list's own totals. These describe the list on screen — period totals
 * come from the dashboard period engine.
 */
import { EXPENSE_CATEGORY } from "@/data/labels";
import { type ExpenseKind, kindOf } from "@/features/finance/labels";
import type { Expense, ExpenseCategory } from "@/types";

export type ExpenseStatus = Expense["status"];

export const EXPENSE_CATEGORIES = Object.keys(EXPENSE_CATEGORY) as ExpenseCategory[];

export const EXPENSE_STATUSES: readonly ExpenseStatus[] = ["pending", "approved", "rejected"];

/** Logged inside the period (both ends inclusive). */
export function expensesBetween(expenses: readonly Expense[], start: Date, end: Date): Expense[] {
  const from = start.getTime();
  const to = end.getTime();
  return expenses.filter((expense) => {
    const at = Date.parse(expense.date);
    return at >= from && at <= to;
  });
}

/** Rejected expenses were never spent on the business's behalf: they count nowhere. */
export const counts = (expense: Expense): boolean => expense.status !== "rejected";

export interface ExpenseFilters {
  query: string;
  category: ExpenseCategory | "all";
  status: ExpenseStatus | "all";
  kind: ExpenseKind | "all";
  memberId: string;
}

export const NO_FILTERS: ExpenseFilters = { query: "", category: "all", status: "all", kind: "all", memberId: "all" };

export function isFiltered(filters: ExpenseFilters): boolean {
  return (
    filters.query.trim() !== "" ||
    filters.category !== "all" ||
    filters.status !== "all" ||
    filters.kind !== "all" ||
    filters.memberId !== "all"
  );
}

/** Search reads the vendor, the description and the job number. */
export function filterExpenses(
  expenses: readonly Expense[],
  filters: ExpenseFilters,
  jobNumber: (jobId: string | undefined) => string | undefined,
): Expense[] {
  const needle = filters.query.trim().toLowerCase();
  return expenses.filter((expense) => {
    if (filters.category !== "all" && expense.category !== filters.category) return false;
    if (filters.status !== "all" && expense.status !== filters.status) return false;
    if (filters.kind !== "all" && kindOf(expense) !== filters.kind) return false;
    if (filters.memberId !== "all" && expense.memberId !== filters.memberId) return false;
    if (!needle) return true;
    const haystack = `${expense.vendor} ${expense.description} ${jobNumber(expense.jobId) ?? ""}`.toLowerCase();
    return haystack.includes(needle);
  });
}

export interface ExpenseListSummary {
  count: number;
  /** Everything listed except rejected expenses. */
  total: number;
  jobCosts: number;
  overhead: number;
  pending: number;
  pendingAmount: number;
  rejected: number;
}

export function summarizeExpenses(expenses: readonly Expense[]): ExpenseListSummary {
  const summary: ExpenseListSummary = {
    count: expenses.length,
    total: 0,
    jobCosts: 0,
    overhead: 0,
    pending: 0,
    pendingAmount: 0,
    rejected: 0,
  };
  for (const expense of expenses) {
    if (expense.status === "rejected") {
      summary.rejected += 1;
      continue;
    }
    summary.total += expense.amount;
    if (kindOf(expense) === "job") summary.jobCosts += expense.amount;
    else summary.overhead += expense.amount;
    if (expense.status === "pending") {
      summary.pending += 1;
      summary.pendingAmount += expense.amount;
    }
  }
  return summary;
}

/** Newest first — the order an approval queue is worked in. */
export function pendingExpenses(expenses: readonly Expense[]): Expense[] {
  return expenses
    .filter((expense) => expense.status === "pending")
    .toSorted((a, b) => Date.parse(b.date) - Date.parse(a.date));
}

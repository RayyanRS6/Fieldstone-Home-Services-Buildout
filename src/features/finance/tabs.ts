/**
 * Finance's tabs live in the URL (`/app/finance?tab=expenses`) so a link can
 * land on one and the back button returns to it. One-shot params a link can
 * add — `category` and `status` pre-filter the expense list — are read once
 * and cleared, like the `new` / `job` deep link in `paths.app.expenseNew`.
 */
import { paths } from "@/app/paths";
import type { ExpenseCategory } from "@/types";
import type { ExpenseStatus } from "./model/expenses";

export type FinanceTab = "overview" | "expenses" | "jobs";

export const FINANCE_TABS: ReadonlyArray<{ value: FinanceTab; label: string }> = [
  { value: "overview", label: "Overview" },
  { value: "expenses", label: "Expenses" },
  { value: "jobs", label: "Job profitability" },
];

export const TAB_PARAM = "tab";
export const CATEGORY_PARAM = "category";
export const STATUS_PARAM = "status";

export function parseTab(value: string | null): FinanceTab {
  return FINANCE_TABS.find((tab) => tab.value === value)?.value ?? "overview";
}

/** A finance tab, optionally with the expense list pre-filtered. */
export function financeTab(
  tab: FinanceTab,
  filter: { category?: ExpenseCategory; status?: ExpenseStatus } = {},
): string {
  const query = new URLSearchParams();
  if (tab !== "overview") query.set(TAB_PARAM, tab);
  if (filter.category) query.set(CATEGORY_PARAM, filter.category);
  if (filter.status) query.set(STATUS_PARAM, filter.status);
  const qs = query.toString();
  return qs ? `${paths.app.finance}?${qs}` : paths.app.finance;
}

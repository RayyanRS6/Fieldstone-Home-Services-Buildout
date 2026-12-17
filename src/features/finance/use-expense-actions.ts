/**
 * The approval workflow on top of the store's expense actions. The store
 * saves quietly here (no sync event, no toast), so these confirm each change.
 */
import { useMemo } from "react";
import { money } from "@/lib/format";
import { notify } from "@/lib/notify";
import { useWorkspaceActions } from "@/store";
import type { Expense } from "@/types";

export interface ExpenseActions {
  approve: (expense: Expense) => void;
  reject: (expense: Expense) => void;
  markReceipt: (expense: Expense) => void;
  remove: (expense: Expense) => void;
}

/** "$1,262.67 at Lennox Stores" */
export function expenseLine(expense: Pick<Expense, "amount" | "vendor">): string {
  return `${money(expense.amount, { cents: true })} at ${expense.vendor}`;
}

export function useExpenseActions(): ExpenseActions {
  const actions = useWorkspaceActions();
  return useMemo(
    () => ({
      approve: (expense) => {
        actions.updateExpense(expense.id, { status: "approved" });
        notify.success("Expense approved", expenseLine(expense));
      },
      reject: (expense) => {
        actions.updateExpense(expense.id, { status: "rejected" });
        notify.info("Expense rejected", `${expenseLine(expense)} is left out of the expense totals.`);
      },
      markReceipt: (expense) => {
        actions.updateExpense(expense.id, { hasReceipt: true });
        notify.success("Receipt on file", expenseLine(expense));
      },
      remove: (expense) => {
        actions.removeExpense(expense.id);
        notify.success("Expense deleted", expenseLine(expense));
      },
    }),
    [actions],
  );
}

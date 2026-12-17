import { CheckIcon, EllipsisIcon, ReceiptTextIcon, Trash2Icon, XIcon } from "lucide-react";
import type { ReactElement } from "react";
import { MENU_POPUP } from "@/components/shell/menu-motion";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { type ExpenseActions, expenseLine } from "@/features/finance/use-expense-actions";
import { cn } from "@/lib/utils";
import type { Expense } from "@/types";

export interface ExpenseRowMenuProps {
  expense: Expense;
  actions: ExpenseActions;
  /** Asks before deleting — the page owns the confirmation dialog. */
  onDelete: (expense: Expense) => void;
}

/** Approve, reject, file the receipt or delete one expense. */
export function ExpenseRowMenu({ expense, actions, onDelete }: ExpenseRowMenuProps): ReactElement {
  return (
    <Menu>
      <Tooltip>
        <TooltipTrigger
          render={
            <MenuTrigger
              render={
                <Button aria-label={`Actions for ${expenseLine(expense)}`} size="icon-sm" variant="ghost" />
              }
            />
          }
        >
          <EllipsisIcon />
        </TooltipTrigger>
        <TooltipPopup>Actions</TooltipPopup>
      </Tooltip>
      <MenuPopup align="end" className={cn("w-52", MENU_POPUP)}>
        {expense.status !== "approved" && (
          <MenuItem onClick={() => actions.approve(expense)}>
            <CheckIcon aria-hidden="true" />
            Approve
          </MenuItem>
        )}
        {expense.status !== "rejected" && (
          <MenuItem onClick={() => actions.reject(expense)}>
            <XIcon aria-hidden="true" />
            Reject
          </MenuItem>
        )}
        {!expense.hasReceipt && (
          <MenuItem onClick={() => actions.markReceipt(expense)}>
            <ReceiptTextIcon aria-hidden="true" />
            Mark receipt received
          </MenuItem>
        )}
        <MenuSeparator />
        <MenuItem onClick={() => onDelete(expense)} variant="destructive">
          <Trash2Icon aria-hidden="true" />
          Delete expense
        </MenuItem>
      </MenuPopup>
    </Menu>
  );
}

import { ReceiptIcon, SearchXIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { Money } from "@/components/shared/money";
import { SectionCard } from "@/components/shared/section-card";
import { ExpenseStatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { EXPENSE_CATEGORY } from "@/data/labels";
import { PERIOD_PHRASE } from "@/features/finance/labels";
import {
  type ExpenseFilters,
  type ExpenseListSummary,
  filterExpenses,
  isFiltered,
  NO_FILTERS,
  summarizeExpenses,
} from "@/features/finance/model/expenses";
import { type ExpenseActions, expenseLine, useExpenseActions } from "@/features/finance/use-expense-actions";
import { type FinancePeriod, usePeriodExpenses } from "@/features/finance/use-finance";
import { money, plural, shortDate } from "@/lib/format";
import { type Lookups, useLookups, useWorkspaceSlice } from "@/store";
import type { Expense } from "@/types";
import { expenseColumns, JobCell } from "./expense-columns";
import { ExpenseRowMenu } from "./expense-row-menu";
import { ExpenseToolbar } from "./expense-toolbar";

const PAGE_SIZE = 15;

export interface ExpensesTabProps {
  period: FinancePeriod;
  filters: ExpenseFilters;
  onFiltersChange: (filters: ExpenseFilters) => void;
  onAddExpense: () => void;
}

/** "148 expenses · $84,210 · 6 pending" — the list's own totals, rejected expenses left out. */
function summaryLine(summary: ExpenseListSummary): string {
  const parts = [plural(summary.count, "expense"), money(summary.total)];
  if (summary.pending > 0) parts.push(`${summary.pending} pending`);
  return parts.join(" · ");
}

/** Every expense logged in the period, searchable and filterable, with the approval workflow in each row. */
export function ExpensesTab({ period, filters, onFiltersChange, onAddExpense }: ExpensesTabProps): ReactElement {
  const everything = useWorkspaceSlice("expenses");
  const expenses = usePeriodExpenses(period);
  const lookups = useLookups();
  const actions = useExpenseActions();
  const [deleting, setDeleting] = useState<Expense | null>(null);

  const rows = useMemo(
    () => filterExpenses(expenses, filters, (jobId) => lookups.job(jobId)?.number),
    [expenses, filters, lookups],
  );
  const summary = useMemo(() => summarizeExpenses(rows), [rows]);
  const columns = useMemo(() => expenseColumns({ lookups, actions, onDelete: setDeleting }), [lookups, actions]);
  const members = useMemo(() => {
    const ids = [...new Set(expenses.map((expense) => expense.memberId))];
    return ids
      .flatMap((id) => {
        const member = lookups.member(id);
        return member ? [{ id, name: member.name }] : [];
      })
      .toSorted((a, b) => a.name.localeCompare(b.name));
  }, [expenses, lookups]);

  const filtered = isFiltered(filters);
  const empty =
    everything.length === 0 ? (
      <EmptyState
        action={
          <Button onClick={onAddExpense} size="sm" variant="outline">
            Add expense
          </Button>
        }
        description="Log materials, payroll, fuel and overhead here, or let technicians log receipts from the field."
        icon={ReceiptIcon}
        title="No expenses yet"
      />
    ) : filtered ? (
      <EmptyState
        action={
          <Button onClick={() => onFiltersChange(NO_FILTERS)} size="sm" variant="outline">
            Clear filters
          </Button>
        }
        compact
        description="Try a different search, or clear the filters."
        icon={SearchXIcon}
        title="No expenses match"
      />
    ) : (
      <EmptyState
        compact
        description={`Nothing was logged ${PERIOD_PHRASE[period.preset]}. Pick a longer period above.`}
        icon={ReceiptIcon}
        title="No expenses in this period"
      />
    );

  return (
    <div className="flex flex-col gap-4">
      {/* Nothing to search or filter until the first expense is logged. */}
      {everything.length > 0 && <ExpenseToolbar filters={filters} members={members} onChange={onFiltersChange} />}
      <SectionCard
        description={rows.length > 0 ? summaryLine(summary) : period.range.label}
        flush
        footer={
          rows.length > 0 ? <Totals books={filtered ? undefined : period.current.costs} summary={summary} /> : undefined
        }
        title="Expenses"
      >
        <DataTable
          columns={columns}
          empty={empty}
          getRowId={(expense) => expense.id}
          initialSort={{ id: "date", direction: "desc" }}
          mobileCard={(expense) => (
            <ExpenseCard actions={actions} expense={expense} lookups={lookups} onDelete={setDeleting} />
          )}
          pageSize={PAGE_SIZE}
          rows={rows}
        />
      </SectionCard>
      <ConfirmDialog
        confirmLabel="Delete expense"
        description={deleting ? deleteDescription(deleting, lookups) : undefined}
        destructive
        onConfirm={() => {
          if (deleting) actions.remove(deleting);
        }}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        open={deleting !== null}
        title="Delete this expense?"
      />
    </div>
  );
}

function deleteDescription(expense: Expense, lookups: Lookups): string {
  const job = lookups.job(expense.jobId);
  const fromJob = job ? `, and its cost comes off ${job.number}` : "";
  return `${expenseLine(expense)} on ${shortDate(expense.date)} is removed from the books${fromJob}. This can't be undone.`;
}

/**
 * The footer strip: what the listed expenses add up to, split the way the business reads it. With nothing
 * filtered out, it also says why the Overview's Expenses for the same period can differ: the books spread a
 * month's bills over the month, while the list dates rent or payroll on the day it was paid.
 */
function Totals({ summary, books }: { summary: ExpenseListSummary; books: number | undefined }): ReactElement {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <span className="nums">
          Job costs {money(summary.jobCosts)} · Overhead {money(summary.overhead)}
          {summary.rejected > 0 && ` · ${plural(summary.rejected, "rejected expense")} not counted`}
        </span>
        <span className="flex items-baseline gap-2">
          <span>Total</span>
          <Money className="font-semibold text-foreground text-sm" value={summary.total} />
        </span>
      </div>
      {books !== undefined && Math.abs(books - summary.total) >= 1 && (
        <p className="nums text-pretty text-xs">
          The Overview books {money(books)} for the period, spreading monthly bills like rent and payroll across the
          month.
        </p>
      )}
    </div>
  );
}

function ExpenseCard({
  expense,
  lookups,
  actions,
  onDelete,
}: {
  expense: Expense;
  lookups: Lookups;
  actions: ExpenseActions;
  onDelete: (expense: Expense) => void;
}): ReactElement {
  return (
    <div className="flex items-start gap-3">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate font-medium text-sm leading-5">{expense.vendor}</span>
        <span className="truncate text-muted-foreground text-xs leading-4">{expense.description}</span>
        <span className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-muted-foreground text-xs">
          <span className="nums">{shortDate(expense.date)}</span>
          <span aria-hidden="true">·</span>
          <span>{EXPENSE_CATEGORY[expense.category].label}</span>
          <span aria-hidden="true">·</span>
          <JobCell expense={expense} job={lookups.job(expense.jobId)} />
        </span>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        <Money
          cents
          className={expense.status === "rejected" ? "text-muted-foreground text-sm line-through" : "font-medium text-sm"}
          value={expense.amount}
        />
        <ExpenseStatusBadge status={expense.status} />
      </div>
      <div className="-me-2 -mt-1 shrink-0">
        <ExpenseRowMenu actions={actions} expense={expense} onDelete={onDelete} />
      </div>
    </div>
  );
}

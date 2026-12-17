import { ReceiptTextIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import type { DataTableColumn } from "@/components/shared/data-table";
import { Money } from "@/components/shared/money";
import { PersonAvatar } from "@/components/shared/person";
import { ExpenseStatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { EXPENSE_CATEGORY, PAYMENT_METHOD } from "@/data/labels";
import { unassignedLabel } from "@/features/finance/labels";
import type { ExpenseStatus } from "@/features/finance/model/expenses";
import type { ExpenseActions } from "@/features/finance/use-expense-actions";
import { shortDate } from "@/lib/format";
import type { Lookups } from "@/store";
import type { Expense, ExpenseCategory, Job } from "@/types";
import { ExpenseRowMenu } from "./expense-row-menu";

/** Work through the queue first: pending, then approved, then rejected. */
const STATUS_ORDER: Record<ExpenseStatus, number> = { pending: 0, approved: 1, rejected: 2 };

export interface ExpenseColumnOptions {
  lookups: Lookups;
  actions: ExpenseActions;
  onDelete: (expense: Expense) => void;
}

export function expenseColumns({ lookups, actions, onDelete }: ExpenseColumnOptions): DataTableColumn<Expense>[] {
  const memberName = (expense: Expense): string => lookups.member(expense.memberId)?.name ?? "Former teammate";
  return [
    {
      id: "date",
      header: "Date",
      cell: (expense) => <span className="nums text-muted-foreground">{shortDate(expense.date)}</span>,
      sortValue: (expense) => Date.parse(expense.date),
      className: "w-0",
    },
    {
      id: "vendor",
      header: "Vendor",
      cell: (expense) => (
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-medium">{expense.vendor}</span>
          <span className="truncate text-muted-foreground text-xs leading-4">{expense.description}</span>
        </div>
      ),
      sortValue: (expense) => expense.vendor,
      className: "w-full max-w-0 min-w-44",
    },
    {
      id: "category",
      header: "Category",
      cell: (expense) => <CategoryChip category={expense.category} />,
      sortValue: (expense) => EXPENSE_CATEGORY[expense.category].label,
      // From lg the sidebar takes 256px: below xl the chip would push the table past a 1024px panel.
      hideBelow: "xl",
    },
    {
      id: "job",
      header: "Job",
      cell: (expense) => <JobCell expense={expense} job={lookups.job(expense.jobId)} />,
      // Expenses without a job sort after every job number.
      sortValue: (expense) => lookups.job(expense.jobId)?.number ?? "~",
    },
    {
      id: "member",
      header: "Logged by",
      cell: (expense) => <LoggedBy name={memberName(expense)} />,
      sortValue: memberName,
      hideBelow: "xl",
    },
    {
      id: "payment",
      header: "Paid with",
      cell: (expense) => <span className="text-muted-foreground">{PAYMENT_METHOD[expense.paymentMethod]}</span>,
      sortValue: (expense) => PAYMENT_METHOD[expense.paymentMethod],
      // DataTable's breakpoints stop at xl; at 1280 this column would push the table past its card.
      className: "max-[90rem]:hidden",
    },
    {
      id: "receipt",
      header: <span className="sr-only">Receipt</span>,
      cell: (expense) => <ReceiptMark has={expense.hasReceipt} />,
      align: "center",
      className: "w-0",
      hideBelow: "xl",
    },
    {
      id: "amount",
      header: "Amount",
      cell: (expense) => (
        <Money
          cents
          className={expense.status === "rejected" ? "text-muted-foreground line-through" : "font-medium"}
          value={expense.amount}
        />
      ),
      sortValue: (expense) => expense.amount,
      align: "right",
    },
    {
      id: "status",
      header: "Status",
      cell: (expense) => <ExpenseStatusBadge status={expense.status} />,
      sortValue: (expense) => STATUS_ORDER[expense.status],
      hideBelow: "md",
    },
    {
      id: "actions",
      header: <span className="sr-only">Actions</span>,
      cell: (expense) => <ExpenseRowMenu actions={actions} expense={expense} onDelete={onDelete} />,
      align: "right",
      className: "w-0",
    },
  ];
}

function CategoryChip({ category }: { category: ExpenseCategory }): ReactElement {
  return (
    <Badge className="align-middle font-normal" variant="outline">
      {EXPENSE_CATEGORY[category].label}
    </Badge>
  );
}

/**
 * The job an expense is charged to; otherwise whether it went into the work
 * in general (payroll, a supplier statement) or is overhead.
 */
export function JobCell({ expense, job }: { expense: Expense; job: Job | undefined }): ReactElement {
  if (!job) return <span className="text-muted-foreground">{unassignedLabel(expense.category)}</span>;
  return (
    <Link
      className="relative rounded-sm font-mono text-[13px] underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:after:absolute pointer-coarse:after:-inset-x-1 pointer-coarse:after:-inset-y-3"
      title={job.title}
      to={paths.app.job(job.id)}
    >
      {job.number}
    </Link>
  );
}

function LoggedBy({ name }: { name: string }): ReactElement {
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="inline-flex align-middle" />}>
        <PersonAvatar name={name} size="sm" />
        <span className="sr-only">{name}</span>
      </TooltipTrigger>
      <TooltipPopup>{name}</TooltipPopup>
    </Tooltip>
  );
}

function ReceiptMark({ has }: { has: boolean }): ReactElement {
  return has ? (
    <span className="inline-flex align-middle text-muted-foreground" title="Receipt on file">
      <ReceiptTextIcon aria-hidden="true" className="size-4" />
      <span className="sr-only">Receipt on file</span>
    </span>
  ) : (
    <span className="text-faint" title="No receipt yet">
      <span aria-hidden="true">—</span>
      <span className="sr-only">No receipt yet</span>
    </span>
  );
}

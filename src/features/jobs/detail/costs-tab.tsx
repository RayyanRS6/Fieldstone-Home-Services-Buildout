import { ReceiptIcon, ReceiptTextIcon } from "lucide-react";
import { type ReactElement, useMemo } from "react";
import { type DataTableColumn, DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { Money } from "@/components/shared/money";
import { PersonAvatar } from "@/components/shared/person";
import { SectionCard } from "@/components/shared/section-card";
import { ExpenseStatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { EXPENSE_CATEGORY } from "@/data/labels";
import { MINUS, money, percent, plural, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useLookups, useWorkspaceSlice } from "@/store";
import type { Expense } from "@/types";
import { COST_BUCKET_LABEL, COST_BUCKETS, marginTone, shownMargin, TONE_TEXT } from "../lib/job-math";
import type { JobRow } from "../lib/rows";

/* ── budget vs actual ──────────────────────────────────────────────────── */

function Variance({ budget, actual }: { budget: number; actual: number }): ReactElement {
  const diff = actual - budget;
  if (budget === 0 && actual === 0) return <span className="text-muted-foreground">Not budgeted</span>;
  if (diff > 0) return <span className="font-medium text-destructive-foreground">{money(diff)} over</span>;
  return <span className="text-muted-foreground">{money(-diff)} left</span>;
}

function BudgetCard({ row }: { row: JobRow }): ReactElement {
  const { job, money: m } = row;
  // One scale for every bucket, so bars compare across labor, materials and the rest.
  const scale = Math.max(1, ...COST_BUCKETS.map((bucket) => Math.max(job.budget[bucket], job.costs[bucket])));

  return (
    <SectionCard
      action={
        <span className="flex items-center gap-3 text-muted-foreground text-xs">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-1.5 w-3 rounded-full bg-foreground/16" />
            Budget
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-1.5 w-3 rounded-full bg-foreground/72" />
            Actual
          </span>
        </span>
      }
      contentClassName="flex flex-col gap-5"
      description={`${money(m.cost)} spent of a ${money(m.budget)} budget`}
      title="Budget vs actual"
    >
      <ul className="flex flex-col gap-4">
        {COST_BUCKETS.map((bucket) => {
          const budget = job.budget[bucket];
          const actual = job.costs[bucket];
          const over = actual > budget;
          const within = Math.min(actual, budget);
          return (
            <li className="flex flex-col gap-2" data-testid="budget-bucket" key={bucket}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-medium">{COST_BUCKET_LABEL[bucket]}</span>
                <span className="nums flex items-baseline gap-2 text-right">
                  <span>
                    {money(actual)}
                    <span className="text-muted-foreground"> / {money(budget)}</span>
                  </span>
                  <span className="text-xs">
                    <Variance actual={actual} budget={budget} />
                  </span>
                </span>
              </div>
              <div className={cn("flex flex-col gap-1", budget === 0 && actual === 0 && "hidden")} role="presentation">
                <div className="h-1.5 overflow-hidden rounded-full">
                  <div
                    className="h-full rounded-full bg-foreground/16 transition-[width] duration-500 ease-(--ease-out-quint)"
                    style={{ width: `${(budget / scale) * 100}%` }}
                  />
                </div>
                <div className="flex h-1.5 overflow-hidden rounded-full">
                  <div
                    className={cn(
                      "h-full bg-foreground/72 transition-[width] duration-500 ease-(--ease-out-quint)",
                      over ? "rounded-s-full" : "rounded-full",
                    )}
                    style={{ width: `${(within / scale) * 100}%` }}
                  />
                  {over && (
                    <div
                      className="h-full rounded-e-full bg-destructive transition-[width] duration-500 ease-(--ease-out-quint)"
                      style={{ width: `${((actual - budget) / scale) * 100}%` }}
                    />
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="flex items-baseline justify-between gap-3 border-t pt-4 text-sm">
        <span className="font-semibold">Total</span>
        <span className="nums flex items-baseline gap-2">
          <span className="font-semibold">{money(m.cost)}</span>
          <span className="text-muted-foreground">/ {money(m.budget)}</span>
          <span className="text-xs">
            <Variance actual={m.cost} budget={m.budget} />
          </span>
        </span>
      </div>
    </SectionCard>
  );
}

/* ── profit ────────────────────────────────────────────────────────────── */

function ProfitCard({ row }: { row: JobRow }): ReactElement {
  const { money: m } = row;
  const margin = shownMargin(row.job, m);
  const projected = margin.basis === "projected";
  const points =
    margin.value !== undefined && m.plannedMargin !== undefined ? (margin.value - m.plannedMargin) * 100 : undefined;
  const pointsText =
    points === undefined
      ? undefined
      : Math.abs(points) < 0.05
        ? "on plan"
        : `${points > 0 ? "+" : MINUS}${Math.abs(points).toFixed(1)} pts vs plan`;

  return (
    <SectionCard contentClassName="flex flex-col gap-4" description="Revenue less cost to date" title="Profit">
      <dl className="flex flex-col gap-2.5 text-sm">
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-muted-foreground">Revenue</dt>
          <dd className="nums">{money(m.revenue)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-muted-foreground">Cost to date</dt>
          <dd className="nums">
            {MINUS}
            {money(m.cost)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 border-t pt-2.5">
          <dt className="font-semibold">{projected ? "Profit so far" : "Gross profit"}</dt>
          <dd className={cn("nums font-semibold", m.profit < 0 && "text-destructive-foreground")}>{money(m.profit)}</dd>
        </div>
      </dl>
      <div className="flex flex-col gap-1 rounded-xl bg-muted/56 p-3.5 dark:bg-muted/40">
        <span className="text-muted-foreground text-xs">{projected ? "Projected margin" : "Margin"}</span>
        <span className="flex items-baseline gap-2">
          <span
            className={cn("nums font-semibold text-2xl tracking-tight", TONE_TEXT[marginTone(margin.value)])}
            data-testid="job-margin"
          >
            {margin.value === undefined ? "—" : percent(margin.value, 1)}
          </span>
          {pointsText && (
            <span
              className={cn(
                "nums text-xs",
                points !== undefined && points < -0.05 ? "text-destructive-foreground" : "text-muted-foreground",
              )}
            >
              {pointsText}
            </span>
          )}
        </span>
        <span className="text-pretty text-muted-foreground text-xs leading-4">
          {m.plannedMargin === undefined
            ? "No contract value yet"
            : projected
              ? `${m.overBudget ? "Costs are already past the budget." : "If the rest of the budget is spent."} The estimate planned ${percent(m.plannedMargin, 1)}.`
              : `The estimate planned ${percent(m.plannedMargin, 1)}.`}
        </span>
      </div>
    </SectionCard>
  );
}

/* ── expenses ──────────────────────────────────────────────────────────── */

/**
 * Receipts rarely cover every cost: crew time is costed from timesheets. Say
 * what the rest of cost to date is, so the list and the budget card agree.
 */
function unreceipted(row: JobRow, expenses: readonly Expense[]): string | undefined {
  const logged = expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const rest = row.money.cost - logged;
  if (rest < 1) return undefined;
  const loggedLabor = expenses.filter((expense) => expense.category === "labor").reduce((sum, e) => sum + e.amount, 0);
  const labor = row.job.costs.labor - loggedLabor;
  return Math.abs(labor - rest) < 1
    ? `The other ${money(rest)} of cost to date is crew labor from timesheets.`
    : `The other ${money(rest)} of cost to date was posted without a receipt.`;
}

function ExpensesCard({ row, onLogExpense }: { row: JobRow; onLogExpense: () => void }): ReactElement {
  const expenses = useWorkspaceSlice("expenses");
  const lookups = useLookups();
  const jobId = row.job.id;
  const rows = useMemo(() => expenses.filter((expense) => expense.jobId === jobId), [expenses, jobId]);
  const total = rows.reduce((sum, expense) => sum + expense.amount, 0);
  const note = unreceipted(row, rows);

  const columns = useMemo(
    (): DataTableColumn<Expense>[] => [
      {
        id: "date",
        header: "Date",
        cell: (expense) => <span className="nums whitespace-nowrap text-muted-foreground">{shortDate(expense.date)}</span>,
        sortValue: (expense) => expense.date,
        className: "w-20",
      },
      {
        id: "vendor",
        header: "Vendor",
        cell: (expense) => (
          <div className="flex min-w-0 flex-col">
            <span className="truncate font-medium">{expense.vendor}</span>
            <span className="truncate text-muted-foreground text-xs">{expense.description}</span>
          </div>
        ),
        sortValue: (expense) => expense.vendor,
        className: "max-w-0 w-[40%]",
      },
      {
        id: "category",
        header: "Category",
        cell: (expense) => <span className="text-muted-foreground">{EXPENSE_CATEGORY[expense.category].label}</span>,
        sortValue: (expense) => expense.category,
        hideBelow: "lg",
      },
      {
        id: "amount",
        header: "Amount",
        cell: (expense) => <Money cents className="font-medium" value={expense.amount} />,
        sortValue: (expense) => expense.amount,
        align: "right",
      },
      {
        id: "status",
        header: "Status",
        cell: (expense) => <ExpenseStatusBadge status={expense.status} />,
        sortValue: (expense) => expense.status,
        hideBelow: "md",
      },
      {
        id: "by",
        header: <span className="sr-only">Logged by</span>,
        cell: (expense) => {
          const member = lookups.member(expense.memberId);
          return member ? (
            <span className="inline-flex" title={`Logged by ${member.name}`}>
              <PersonAvatar hue={member.hue} initials={member.initials} name={member.name} size="sm" />
              <span className="sr-only">{member.name}</span>
            </span>
          ) : null;
        },
        sortValue: (expense) => lookups.member(expense.memberId)?.name ?? "",
        align: "right",
        className: "w-14",
        hideBelow: "md",
      },
    ],
    [lookups],
  );

  return (
    <SectionCard
      action={
        <Button className="-me-2" data-testid="costs-log-expense" onClick={onLogExpense} size="sm" variant="ghost">
          <ReceiptIcon aria-hidden="true" />
          Log expense
        </Button>
      }
      description={rows.length > 0 ? `${plural(rows.length, "expense")} · ${money(total, { cents: true })}` : "Receipts and costs logged against this job"}
      flush={rows.length > 0}
      footer={rows.length > 0 ? note : undefined}
      title="Expenses"
    >
      {rows.length > 0 ? (
        <DataTable
          columns={columns}
          getRowId={(expense) => expense.id}
          initialSort={{ id: "date", direction: "desc" }}
          mobileCard={(expense) => {
            const member = lookups.member(expense.memberId);
            return (
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="truncate font-medium text-sm">{expense.vendor}</span>
                  <Money cents className="shrink-0 font-medium text-sm" value={expense.amount} />
                </div>
                <p className="text-pretty text-muted-foreground text-xs">{expense.description}</p>
                <div className="flex items-center gap-2 text-muted-foreground text-xs">
                  <span className="nums">{shortDate(expense.date)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{EXPENSE_CATEGORY[expense.category].label}</span>
                  {member && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{member.name}</span>
                    </>
                  )}
                  <ExpenseStatusBadge className="ms-auto shrink-0" size="sm" status={expense.status} />
                </div>
              </div>
            );
          }}
          pageSize={8}
          rows={rows}
        />
      ) : (
        <EmptyState
          action={
            <Button onClick={onLogExpense} size="sm" variant="outline">
              <ReceiptIcon aria-hidden="true" />
              Log the first expense
            </Button>
          }
          compact
          description="Materials, sub invoices and crew hours logged here roll into cost to date and the margin above."
          icon={ReceiptTextIcon}
          title="No expenses yet"
        />
      )}
    </SectionCard>
  );
}

/** Budget vs actual per bucket, the profit it leaves, and every expense behind the numbers. */
export function CostsTab({ row, onLogExpense }: { row: JobRow; onLogExpense: () => void }): ReactElement {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <BudgetCard row={row} />
        <ProfitCard row={row} />
      </div>
      <ExpensesCard onLogExpense={onLogExpense} row={row} />
    </div>
  );
}

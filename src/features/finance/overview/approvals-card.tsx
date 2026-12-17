import { CheckIcon, CircleCheckIcon, XIcon } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type ReactElement, type ReactNode, useMemo } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { EmptyState } from "@/components/shared/empty-state";
import { PersonAvatar } from "@/components/shared/person";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { CardLink, CardScroll } from "@/features/dashboard/card-parts";
import { unassignedLabel } from "@/features/finance/labels";
import { pendingExpenses } from "@/features/finance/model/expenses";
import { financeTab } from "@/features/finance/tabs";
import { type ExpenseActions, expenseLine, useExpenseActions } from "@/features/finance/use-expense-actions";
import { dayLabel, firstName, money, plural, shortDate } from "@/lib/format";
import { useLookups, useWorkspaceSlice } from "@/store";
import type { Expense } from "@/types";

/** "Today" · "Yesterday" · "Nov 28" — short enough for a meta line. */
function relativeDay(date: string): string {
  const label = dayLabel(date);
  return label === "Today" || label === "Yesterday" ? label : shortDate(date);
}

/**
 * The approval queue: expenses the team logged that still need a yes or a no.
 * It is a to-do list rather than a period figure, so it shows everything
 * pending whatever the period.
 */
export function ApprovalsCard({ className }: { className?: string }): ReactElement {
  const expenses = useWorkspaceSlice("expenses");
  const actions = useExpenseActions();
  const pending = useMemo(() => pendingExpenses(expenses), [expenses]);
  const total = pending.reduce((sum, expense) => sum + expense.amount, 0);

  return (
    <SectionCard
      action={
        pending.length > 0 ? <CardLink to={financeTab("expenses", { status: "pending" })}>Review all</CardLink> : undefined
      }
      className={className}
      contentClassName="flex min-h-0 flex-col"
      description={
        pending.length > 0
          ? `${plural(pending.length, "expense")} · ${money(total)} to review`
          : "Expenses your team logs land here"
      }
      flush={pending.length > 0}
      title="Pending approval"
    >
      {pending.length > 0 ? (
        <CardScroll className="max-h-[22rem] flex-1">
          <ApprovalList actions={actions} expenses={pending} />
        </CardScroll>
      ) : (
        <EmptyState
          className="my-auto"
          compact
          description="Receipts your technicians log from the field wait here for a yes or a no."
          icon={CircleCheckIcon}
          title="Nothing to approve"
        />
      )}
    </SectionCard>
  );
}

function ApprovalList({ expenses, actions }: { expenses: readonly Expense[]; actions: ExpenseActions }): ReactElement {
  const lookups = useLookups();
  const reduceMotion = useReducedMotion();
  return (
    <ul className="flex flex-col py-1.5">
      <AnimatePresence initial={false}>
        {expenses.map((expense) => {
          const member = lookups.member(expense.memberId);
          const job = lookups.job(expense.jobId);
          return (
            <motion.li
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
              key={expense.id}
              layout={!reduceMotion}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="flex min-h-14 items-center gap-3 px-4 py-2 sm:px-5">
                <PersonAvatar name={member?.name ?? "Former teammate"} size="sm" />
                <div className="flex min-w-0 flex-1 flex-col" title={expense.description}>
                  <span className="flex min-w-0 items-baseline justify-between gap-3">
                    <span className="truncate font-medium text-sm leading-5">{expense.vendor}</span>
                    <span className="nums shrink-0 font-medium text-sm">{money(expense.amount, { cents: true })}</span>
                  </span>
                  <span className="truncate text-muted-foreground text-xs leading-4">
                    {member ? firstName(member.name) : "Former teammate"} ·{" "}
                    {job ? <JobLink id={job.id}>{job.number}</JobLink> : unassignedLabel(expense.category)} ·{" "}
                    {relativeDay(expense.date)}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <DecisionButton
                    icon={<XIcon />}
                    label="Reject"
                    onClick={() => actions.reject(expense)}
                    target={expenseLine(expense)}
                  />
                  <DecisionButton
                    icon={<CheckIcon />}
                    label="Approve"
                    onClick={() => actions.approve(expense)}
                    target={expenseLine(expense)}
                  />
                </div>
              </div>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}

function JobLink({ id, children }: { id: string; children: ReactNode }): ReactElement {
  return (
    <Link
      className="relative font-mono text-[11px] text-foreground underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none pointer-coarse:after:absolute pointer-coarse:after:-inset-x-1 pointer-coarse:after:-inset-y-3"
      to={paths.app.job(id)}
    >
      {children}
    </Link>
  );
}

function DecisionButton({
  label,
  target,
  icon,
  onClick,
}: {
  label: string;
  target: string;
  icon: ReactNode;
  onClick: () => void;
}): ReactElement {
  return (
    <Tooltip>
      <TooltipTrigger
        render={<Button aria-label={`${label} ${target}`} onClick={onClick} size="icon-sm" variant="outline" />}
      >
        {icon}
      </TooltipTrigger>
      <TooltipPopup>{label}</TooltipPopup>
    </Tooltip>
  );
}

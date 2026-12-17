import { ReceiptIcon } from "lucide-react";
import type { ReactElement } from "react";
import { BarList, chartColor } from "@/components/charts";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { CardLink } from "@/features/dashboard/card-parts";
import type { SpendBreakdown, SpendSlice } from "@/features/finance/model/spend";
import { financeTab } from "@/features/finance/tabs";
import { money, percent, plural } from "@/lib/format";
import type { ExpenseCategory } from "@/types";

/** Rows before the smallest categories fold into one. */
const MAX_ROWS = 6;

const JOB_COSTS = chartColor(1);
const OVERHEAD = chartColor(2);

interface Row {
  label: string;
  value: number;
  share: number;
  /** Job-cost categories take the job-cost colour of the split bar below. */
  jobCost: boolean;
  /** Set for a single category: the row opens the expense list filtered to it. */
  category?: ExpenseCategory;
  /** The categories folded into the last row. */
  folded?: string;
}

const rowOf = (slice: SpendSlice): Row => ({
  label: slice.label,
  value: slice.value,
  share: slice.share,
  jobCost: slice.jobCost,
  category: slice.category,
});

function rowsOf(slices: readonly SpendSlice[]): Row[] {
  if (slices.length <= MAX_ROWS) return slices.map(rowOf);
  const tail = slices.slice(MAX_ROWS - 1);
  return [
    ...slices.slice(0, MAX_ROWS - 1).map(rowOf),
    {
      label: plural(tail.length, "more category", "more categories"),
      value: tail.reduce((sum, slice) => sum + slice.value, 0),
      share: tail.reduce((sum, slice) => sum + slice.share, 0),
      jobCost: tail.every((slice) => slice.jobCost),
      folded: tail.map((slice) => slice.label).join(", "),
    },
  ];
}

export interface SpendCardProps {
  spend: SpendBreakdown;
  periodLabel: string;
  onAddExpense: () => void;
  className?: string;
}

/**
 * "Where the money goes": the period's expenses by category, then the split
 * between costs booked to jobs and the overhead of running the business.
 */
export function SpendCard({ spend, periodLabel, onAddExpense, className }: SpendCardProps): ReactElement {
  const description =
    spend.basis === "all" ? `${periodLabel} · split like every expense on record` : `${periodLabel} · by category`;

  if (spend.total <= 0) {
    const neverLogged = spend.basis === "none";
    return (
      <SectionCard className={className} contentClassName="flex" description={description} title="Where the money goes">
        <EmptyState
          action={
            neverLogged ? (
              <Button onClick={onAddExpense} size="sm" variant="outline">
                Add expense
              </Button>
            ) : undefined
          }
          className="m-auto"
          compact
          description={
            neverLogged
              ? "Log materials, fuel, payroll and overhead, and the split shows up here."
              : "Nothing was spent in this period. Pick a longer one to see the split."
          }
          icon={ReceiptIcon}
          title={neverLogged ? "No expenses yet" : "No expenses in this period"}
        />
      </SectionCard>
    );
  }

  const rows = rowsOf(spend.slices);
  return (
    <SectionCard
      action={<CardLink to={financeTab("expenses")}>All expenses</CardLink>}
      className={className}
      contentClassName="flex flex-col gap-5"
      description={description}
      title="Where the money goes"
    >
      <BarList
        format={money}
        items={rows.map((row) => ({
          label: row.folded ? <span title={row.folded}>{row.label}</span> : row.label,
          value: row.value,
          color: row.jobCost ? JOB_COSTS : OVERHEAD,
          hint: percent(row.share),
          href: row.category ? financeTab("expenses", { category: row.category }) : undefined,
        }))}
        sort={false}
      />
      <SplitSummary spend={spend} />
    </SectionCard>
  );
}

/** Job costs vs overhead: one two-part bar and the figures under it. */
function SplitSummary({ spend }: { spend: SpendBreakdown }): ReactElement {
  const jobShare = Math.min(1, Math.max(0, spend.jobShare));
  return (
    <div className="mt-auto flex flex-col gap-2.5 border-t pt-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-medium text-[13px]">Job costs vs overhead</h3>
        <span className="nums text-muted-foreground text-xs">{money(spend.total)}</span>
      </div>
      <div aria-hidden="true" className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-muted">
        {jobShare > 0 && (
          <span className="h-full rounded-s-full" style={{ width: `${jobShare * 100}%`, backgroundColor: JOB_COSTS }} />
        )}
        {jobShare < 1 && <span className="h-full flex-1 rounded-e-full" style={{ backgroundColor: OVERHEAD }} />}
      </div>
      <dl className="grid grid-cols-2 gap-3 text-xs">
        <SplitFigure color={JOB_COSTS} label="Job costs" share={jobShare} value={spend.jobCosts} />
        <SplitFigure align="end" color={OVERHEAD} label="Overhead" share={1 - jobShare} value={spend.overhead} />
      </dl>
    </div>
  );
}

function SplitFigure({
  label,
  value,
  share,
  color,
  align = "start",
}: {
  label: string;
  value: number;
  share: number;
  color: string;
  align?: "start" | "end";
}): ReactElement {
  return (
    <div className={align === "end" ? "flex flex-col items-end text-right" : "flex flex-col"}>
      <dt className="flex items-center gap-1.5 text-muted-foreground">
        <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: color }} />
        {label}
      </dt>
      <dd className="nums mt-0.5 font-medium text-foreground text-sm">
        {money(value)} <span className="font-normal text-muted-foreground text-xs">· {percent(share)}</span>
      </dd>
    </div>
  );
}

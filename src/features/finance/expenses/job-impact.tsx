import type { ReactElement } from "react";
import { costPartOf } from "@/features/finance/labels";
import { jobFinancials, withExtraCost } from "@/features/finance/model/job-financials";
import { money, percent } from "@/lib/format";
import type { ExpenseCategory, Job } from "@/types";

const marginText = (margin: number | undefined): string => (margin === undefined ? "—" : percent(margin));

export interface JobImpactProps {
  job: Job;
  category: ExpenseCategory;
  /** Undefined until an amount is typed. */
  amount: number | undefined;
}

/**
 * What the expense does to its job, written for the hint under the job picker:
 * the costs before and after, the budget line and the margin it leaves. An
 * open job's margin is projected on its budget, so spending inside the budget
 * leaves it where it was — and the hint says so.
 */
export function JobImpact({ job, category, amount }: JobImpactProps): ReactElement {
  const before = jobFinancials(job, "");
  const budget = before.budget > 0 ? ` of a ${money(before.budget)} budget` : "";

  if (amount === undefined || amount <= 0) {
    return (
      <span className="nums">
        {job.number} has {money(before.costs)} in costs so far{budget} · {marginText(before.margin)}{" "}
        {before.finished ? "margin" : "projected margin"}
      </span>
    );
  }

  const after = jobFinancials(withExtraCost(job, costPartOf(category), amount), "");
  const marginMoves = Math.round((after.margin ?? 0) * 1000) !== Math.round((before.margin ?? 0) * 1000);
  return (
    <span className="nums">
      Costs {money(before.costs)} → {money(after.costs)}
      {after.overBudget ? (
        <>
          {" "}
          · <span className="text-destructive-foreground">{money(after.variance)} over budget</span>
        </>
      ) : (
        budget
      )}{" "}
      ·{" "}
      {marginMoves ? (
        <>
          margin {marginText(before.margin)} → <span className="font-medium text-foreground">{marginText(after.margin)}</span>
        </>
      ) : (
        <>margin holds at {marginText(after.margin)}</>
      )}
    </span>
  );
}

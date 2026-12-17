import type { ReactElement, ReactNode } from "react";
import { ProgressRing } from "@/components/charts/progress-ring";
import { JOB_STATUS, TONE_COLOR } from "@/data/labels";
import { NumberTicker } from "@/components/shared/number-ticker";
import { money, number, percent, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { isFinished, marginTone, shownMargin, TONE_TEXT } from "../lib/job-math";
import type { JobRow } from "../lib/rows";
import { currentStage } from "../lib/workflow";

const formatMoney = (value: number): string => money(value);
// One decimal, like the Profit card on the costs tab: the two sit on the same page.
const formatPercent = (value: number): string => percent(value, 1);

function Metric({
  label,
  value,
  hint,
  className,
}: {
  label: string;
  value: ReactNode;
  hint: ReactNode;
  className?: string;
}): ReactElement {
  return (
    <dl className={cn("flex min-w-0 flex-col gap-1 bg-card px-4 py-3.5 sm:gap-1.5 sm:p-4 sm:px-5", className)}>
      <dt className="truncate font-medium text-[13px] text-muted-foreground leading-5">{label}</dt>
      <dd className="nums truncate font-semibold text-foreground text-lg leading-7 tracking-tight sm:text-xl">{value}</dd>
      <dd className="truncate text-muted-foreground text-xs leading-4">{hint}</dd>
    </dl>
  );
}

/** Short enough for the narrowest cell: what is unpaid, else how much of the contract is billed. */
function billing(row: JobRow): string {
  const { job } = row;
  if (job.invoiced <= 0) return "Not invoiced yet";
  const outstanding = job.invoiced - job.paid;
  if (outstanding > 0) return `${money(outstanding)} unpaid`;
  if (job.invoiced >= job.revenue) return "Paid in full";
  return `Paid · ${percent(job.invoiced / job.revenue)} of contract`;
}

/**
 * Where the job stands in one row: workflow progress, then the money — revenue,
 * cost to date, profit, margin and billing.
 */
export function JobSummary({ row }: { row: JobRow }): ReactElement {
  const { job, money: m, workflow } = row;
  const stage = currentStage(workflow);
  const finished = isFinished(job.status);
  const total = workflow.stages.length;
  const position = workflow.currentIndex === -1 ? total : workflow.currentIndex + 1;
  const margin = shownMargin(job, m);
  // Open work hasn't spent its budget yet: revenue − cost to date would read as profit the job hasn't made.
  // It shows where profit lands if the budget holds — the projected margin's twin. Finished work shows what it made.
  const projected = margin.basis === "projected";
  const profit = projected ? (m.budget > 0 || m.cost > 0 ? m.revenue - Math.max(m.cost, m.budget) : undefined) : m.profit;
  const profitTone = profit !== undefined && profit < 0 ? "error" : "neutral";

  return (
    <div className="@container min-w-0" data-testid="job-summary">
      <div className="grid grid-cols-2 gap-3 *:rounded-2xl *:border *:shadow-xs/5 @xl:grid-cols-3 @[64rem]:grid-cols-[1.35fr_repeat(5,minmax(0,1fr))]">
        <div className="col-span-2 flex min-w-0 items-center gap-4 bg-card p-4 @xl:col-span-1 sm:px-5">
          <ProgressRing
            color={TONE_COLOR[JOB_STATUS[job.status].tone]}
            size={60}
            strokeWidth={6}
            value={job.progress}
          >
            {job.progress}%
          </ProgressRing>
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="font-medium text-[13px] text-muted-foreground leading-5">
              {finished ? "All stages done" : total > 0 ? `Stage ${number(position)} of ${number(total)}` : "Workflow"}
            </p>
            <p className="line-clamp-2 text-pretty font-semibold text-sm leading-5" data-testid="job-current-stage">
              {stage?.stage.name ?? "Not started"}
            </p>
            <p className="nums text-muted-foreground text-xs leading-4">
              {workflow.totalTasks > 0
                ? `${number(workflow.doneTasks)} of ${plural(workflow.totalTasks, "task")} done`
                : "No checklist for this job"}
            </p>
          </div>
        </div>
        <Metric hint="Contract value" label="Revenue" value={<NumberTicker format={formatMoney} value={m.revenue} />} />
        <Metric
          hint={
            m.overBudget ? (
              <span className="text-destructive-foreground">{money(m.variance)} over budget</span>
            ) : (
              `of ${money(m.budget)} budget`
            )
          }
          label="Cost to date"
          value={
            <NumberTicker
              className={cn(m.overBudget && "text-destructive-foreground")}
              format={formatMoney}
              value={m.cost}
            />
          }
        />
        <Metric
          hint={
            !projected
              ? "Revenue − costs"
              : profit === undefined
                ? "No budget yet"
                : m.overBudget
                  ? "Revenue − cost so far"
                  : "If the budget holds"
          }
          label={projected ? "Projected profit" : "Gross profit"}
          value={
            profit === undefined ? (
              "—"
            ) : (
              <NumberTicker className={TONE_TEXT[profitTone]} format={formatMoney} value={profit} />
            )
          }
        />
        <Metric
          hint={m.plannedMargin === undefined ? "No contract value yet" : `${percent(m.plannedMargin, 1)} planned`}
          label={margin.basis === "projected" ? "Projected margin" : "Margin"}
          value={
            margin.value === undefined ? (
              "—"
            ) : (
              <NumberTicker
                className={TONE_TEXT[marginTone(margin.value)]}
                format={formatPercent}
                value={margin.value}
              />
            )
          }
        />
        <Metric
          className="col-span-2 @xl:col-span-1"
          hint={billing(row)}
          label="Invoiced"
          value={<NumberTicker format={formatMoney} value={job.invoiced} />}
        />
      </div>
    </div>
  );
}

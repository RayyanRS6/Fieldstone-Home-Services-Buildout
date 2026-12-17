import type { ReactElement } from "react";
import { type FinancePeriod, useProfitGroups, useSpendBreakdown } from "@/features/finance/use-finance";
import { ApprovalsCard } from "./approvals-card";
import { FinanceKpis } from "./finance-kpis";
import { ProfitGroupsCard } from "./profit-groups-card";
import { RankedJobsCard } from "./ranked-jobs-card";
import { SpendCard } from "./spend-card";
import { TrendCard } from "./trend-card";

/*
 * One grid, three shapes; the source order is the phone order.
 *
 *   KPI strip ······························································· 12
 *   revenue, expenses & profit ········· 7 │ where the money goes ············ 5
 *   profit by industry ················ 7 │ pending approval ················ 5
 *   most and least profitable jobs ·········································· 12
 *
 * From md the spend split and the approval queue share a row. On xl the queue
 * takes the height the profit table sets (`contain-size`) and scrolls inside it,
 * so a long queue never leaves the table floating in an oversized card.
 */
const PLACE = {
  kpis: "animate-enter [--i:1] md:col-span-2 xl:col-span-12",
  trend: "animate-enter [--i:2] md:col-span-2 xl:col-span-7",
  spend: "animate-enter [--i:3] xl:col-span-5",
  approvals: "animate-enter [--i:4] xl:col-span-5 xl:col-start-8 xl:row-start-3 xl:contain-size xl:[--i:5]",
  profit: "animate-enter [--i:5] md:col-span-2 xl:col-span-7 xl:col-start-1 xl:row-start-3 xl:[--i:4]",
  ranked: "animate-enter [--i:6] md:col-span-2 xl:col-span-12",
} as const;

export interface OverviewTabProps {
  period: FinancePeriod;
  onAddExpense: () => void;
}

export function OverviewTab({ period, onAddExpense }: OverviewTabProps): ReactElement {
  const spend = useSpendBreakdown(period);
  const profit = useProfitGroups(period);
  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12">
      <FinanceKpis className={PLACE.kpis} period={period} />
      <TrendCard className={PLACE.trend} months={period.months} />
      <SpendCard
        className={PLACE.spend}
        onAddExpense={onAddExpense}
        periodLabel={period.range.label}
        spend={spend}
      />
      <ApprovalsCard className={PLACE.approvals} />
      <ProfitGroupsCard className={PLACE.profit} periodLabel={period.range.label} profit={profit} />
      <RankedJobsCard className={PLACE.ranked} period={period} />
    </div>
  );
}

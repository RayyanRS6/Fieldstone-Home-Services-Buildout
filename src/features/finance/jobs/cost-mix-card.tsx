import { PieChartIcon } from "lucide-react";
import { type ReactElement, useMemo } from "react";
import { Donut } from "@/components/charts";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { COST_PART, COST_PARTS } from "@/features/finance/labels";
import type { JobFinancials } from "@/features/finance/model/job-financials";
import { money, plural } from "@/lib/format";

/**
 * Labor, materials, subcontractors and other across the listed jobs — the
 * list's own costs to date, the same figures the table rows add up to.
 */
export function CostMixCard({ rows, className }: { rows: readonly JobFinancials[]; className?: string }): ReactElement {
  const { data, total, jobs } = useMemo(() => {
    const sums = { labor: 0, materials: 0, subcontractors: 0, other: 0 };
    let withCosts = 0;
    for (const row of rows) {
      if (row.costs > 0) withCosts += 1;
      for (const part of COST_PARTS) sums[part] += row.job.costs[part];
    }
    return {
      data: COST_PARTS.filter((part) => sums[part] > 0).map((part) => ({
        label: COST_PART[part].short,
        value: sums[part],
        color: COST_PART[part].color,
      })),
      total: COST_PARTS.reduce((sum, part) => sum + sums[part], 0),
      jobs: withCosts,
    };
  }, [rows]);

  return (
    <SectionCard
      className={className}
      contentClassName="flex flex-col justify-center"
      description={total > 0 ? `Costs to date on ${plural(jobs, "job")}` : "Costs booked to the listed jobs"}
      title="Job cost mix"
    >
      {total > 0 ? (
        <Donut centerLabel="Job costs" centerValue={money(total)} data={data} format={money} height={168} legend="right" />
      ) : (
        <EmptyState
          compact
          description="Labor, materials and subcontractor costs show here once jobs start booking them."
          icon={PieChartIcon}
          title="No job costs yet"
        />
      )}
    </SectionCard>
  );
}

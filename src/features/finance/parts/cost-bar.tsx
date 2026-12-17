import type { ReactElement } from "react";
import { ChartLegend } from "@/components/charts";
import { COST_PART, COST_PARTS } from "@/features/finance/labels";
import { costTotal } from "@/features/finance/model/job-financials";
import { money } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { JobCosts } from "@/types";

/** A job's costs as one thin bar split into labor, materials, subcontractors and other. */
export function CostBar({ costs, className }: { costs: JobCosts; className?: string }): ReactElement {
  const total = costTotal(costs);
  return (
    <span
      aria-hidden="true"
      className={cn("flex h-1.5 w-16 shrink-0 gap-px overflow-hidden rounded-full bg-muted", className)}
    >
      {total > 0 &&
        COST_PARTS.map((part) =>
          costs[part] > 0 ? (
            <span
              className="h-full first:rounded-s-full last:rounded-e-full"
              key={part}
              style={{ width: `${(costs[part] / total) * 100}%`, backgroundColor: COST_PART[part].color }}
            />
          ) : null,
        )}
    </span>
  );
}

/** "Labor $1,200 · Materials $860 · …" — the bar's words, for screen readers and tooltips. */
export function describeCosts(costs: JobCosts): string {
  const parts = COST_PARTS.filter((part) => costs[part] > 0).map(
    (part) => `${COST_PART[part].label} ${money(costs[part])}`,
  );
  return parts.length > 0 ? parts.join(" · ") : "No costs booked yet";
}

/** The four cost colours, for a card header. */
export function CostLegend({ className }: { className?: string }): ReactElement {
  return (
    <ChartLegend
      className={className}
      items={COST_PARTS.map((part) => ({ label: COST_PART[part].short, color: COST_PART[part].color }))}
    />
  );
}

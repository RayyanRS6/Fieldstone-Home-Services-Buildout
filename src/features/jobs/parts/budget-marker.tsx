import type { ReactElement } from "react";
import { ToneBadge, ToneDot } from "@/components/shared/status-badge";
import { money } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { JobMoney } from "../lib/job-math";

/**
 * Budget health in one glance: a red "Over budget" chip when costs ran past
 * the estimate's budget, a quiet green dot otherwise. Nothing while the job
 * has no budget to measure against.
 */
export function BudgetMarker({ money: m, className }: { money: JobMoney; className?: string }): ReactElement | null {
  if (m.overBudget) {
    return (
      <ToneBadge className={className} size="sm" tone="error">
        Over budget
      </ToneBadge>
    );
  }
  if (m.budget <= 0) return null;
  return (
    <span
      className={cn("inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] text-muted-foreground leading-4", className)}
      title={`${money(m.cost)} of the ${money(m.budget)} budget spent`}
    >
      <ToneDot className="size-1.5" tone="success" />
      On budget
    </span>
  );
}

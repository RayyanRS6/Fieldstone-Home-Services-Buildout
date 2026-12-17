import { CheckIcon, LayersIcon, PencilIcon, PlusIcon, UsersIcon } from "lucide-react";
import type { ReactElement } from "react";
import { ToneBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { LIVE_MODULES } from "@/data/modules";
import { money, number, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { type BillingPeriod, type PlanStats, yearlyBreakdown } from "./billing";

/** The lowest add-on price among the industries a company can activate today. */
const CHEAPEST_ADD_ON = Math.min(...LIVE_MODULES.map((mod) => mod.monthlyPrice));

/** One plan as we sell it, with what it earns today. */
export function PlanCard({
  stats,
  period,
  onEdit,
}: {
  stats: PlanStats;
  period: BillingPeriod;
  onEdit: () => void;
}): ReactElement {
  const { plan, companies, mrr } = stats;
  const yearly = yearlyBreakdown(plan);

  return (
    <Card
      className={cn("flex min-w-0 flex-col", plan.highlighted && "border-foreground/24 shadow-sm")}
      data-testid={`plan-card-${plan.id}`}
    >
      <div className="flex flex-1 flex-col gap-5 p-5">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold text-base">{plan.name}</h3>
            {plan.highlighted && <ToneBadge tone="brand">Most popular</ToneBadge>}
          </div>
          {/* Room for the longest description at each width, so the prices line up across the row. */}
          <p className="min-h-10 text-pretty text-muted-foreground text-sm xl:min-h-15">{plan.description}</p>
        </div>

        <div>
          <div className="flex items-baseline gap-1">
            <span className="nums font-semibold text-3xl tracking-tight" data-testid="plan-price">
              {money(period === "monthly" ? plan.priceMonthly : plan.priceYearly)}
            </span>
            <span className="text-muted-foreground text-sm">{period === "monthly" ? "/mo" : "/yr"}</span>
          </div>
          <p className="nums mt-1 text-muted-foreground text-xs">
            {period === "monthly"
              ? `or ${money(plan.priceYearly)} a year — two months free`
              : `${money(yearly.perMonth)}/mo billed yearly · saves ${money(yearly.saving)}`}
          </p>
        </div>

        <ul className="flex flex-col gap-2 border-y py-4 text-sm">
          <li className="flex items-center gap-2.5">
            <UsersIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <span>
              <span className="nums font-medium">{number(plan.seatsIncluded)}</span> seats
            </span>
          </li>
          <li className="flex items-center gap-2.5">
            <LayersIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <span>
              <span className="nums font-medium">{number(plan.modulesIncluded)}</span>{" "}
              {plan.modulesIncluded === 1 ? "industry" : "industries"} included
            </span>
          </li>
          <li className="flex items-center gap-2.5 text-muted-foreground">
            <PlusIcon aria-hidden="true" className="size-4 shrink-0" />
            More from {money(CHEAPEST_ADD_ON)}/mo each
          </li>
        </ul>

        <ul className="flex flex-col gap-2">
          {plan.features.map((feature) => (
            <li className="flex gap-2.5 text-sm" key={feature}>
              <CheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
              <span className="text-pretty">{feature}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex items-center justify-between gap-3 rounded-b-[calc(var(--radius-2xl)-1px)] border-t bg-muted/72 px-5 py-3">
        <span className="nums min-w-0 text-[13px] text-muted-foreground">
          {companies.length > 0 ? (
            <>
              {plural(companies.length, "company", "companies")} ·{" "}
              <span className="font-medium text-foreground">
                {period === "monthly" ? `${money(mrr)} MRR` : `${money(mrr * 12)} ARR`}
              </span>
            </>
          ) : (
            "No companies yet"
          )}
        </span>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                aria-label={`Edit ${plan.name}`}
                className="-me-1.5 shrink-0"
                data-testid="edit-plan"
                onClick={onEdit}
                size="icon-sm"
                variant="ghost"
              />
            }
          >
            <PencilIcon aria-hidden="true" />
          </TooltipTrigger>
          <TooltipPopup>Edit plan</TooltipPopup>
        </Tooltip>
      </div>
    </Card>
  );
}

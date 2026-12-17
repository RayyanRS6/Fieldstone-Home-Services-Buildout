import { CheckIcon } from "lucide-react";
import type { ReactElement } from "react";
import { ToneBadge } from "@/components/shared/status-badge";
import { Radio, RadioGroup } from "@/components/ui/radio-group";
import { PLANS } from "@/data/plans";
import { money, number, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PlanId } from "@/types";

function isPlanId(value: unknown): value is PlanId {
  return PLANS.some((plan) => plan.id === value);
}

/** The house style for a selectable card: the brand ring marks the choice. */
export const CHOICE_CARD =
  "relative flex cursor-pointer rounded-xl border bg-card transition-[border-color,box-shadow,background-color] duration-150 ease-(--ease-out-quint) hover:bg-accent/40 has-data-checked:border-brand/60 has-data-checked:shadow-[0_0_0_1px_var(--brand)] has-data-checked:hover:bg-card has-focus-visible:ring-2 has-focus-visible:ring-ring";

/**
 * The four plans as radio cards: price, seats, industries included and the
 * top features. Two columns once their container is wide enough.
 */
export function PlanCards({
  value,
  onChange,
  current,
  className,
}: {
  value: PlanId;
  onChange: (plan: PlanId) => void;
  /** Marks the plan the company is on now. */
  current?: PlanId;
  className?: string;
}): ReactElement {
  return (
    <RadioGroup
      aria-label="Plan"
      className={cn("grid gap-3 @lg:grid-cols-2", className)}
      onValueChange={(next) => {
        if (isPlanId(next)) onChange(next);
      }}
      value={value}
    >
      {PLANS.map((plan) => (
        <label className={cn(CHOICE_CARD, "flex-col gap-3 p-4")} key={plan.id}>
          <span className="flex items-start justify-between gap-3">
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-sm">{plan.name}</span>
                {plan.id === current ? (
                  <ToneBadge size="sm" tone="neutral">
                    Current
                  </ToneBadge>
                ) : (
                  plan.highlighted && (
                    <ToneBadge size="sm" tone="brand">
                      Most popular
                    </ToneBadge>
                  )
                )}
              </span>
              <span className="text-muted-foreground text-xs leading-4">{plan.description}</span>
            </span>
            <Radio className="mt-0.5" value={plan.id} />
          </span>
          <span className="flex items-baseline gap-1">
            <span className="nums font-semibold text-2xl tracking-tight">{money(plan.priceMonthly)}</span>
            <span className="text-muted-foreground text-xs">/ month</span>
          </span>
          <span className="nums text-[13px]">
            {plural(plan.seatsIncluded, "seat")} · {number(plan.modulesIncluded)}{" "}
            {plan.modulesIncluded === 1 ? "industry" : "industries"} included
          </span>
          <ul className="flex flex-col gap-1 border-t pt-3">
            {plan.features
              .filter((feature) => !feature.startsWith("Everything in"))
              .slice(0, 3)
              .map((feature) => (
                <li className="flex items-start gap-2 text-muted-foreground text-xs leading-4" key={feature}>
                  <CheckIcon aria-hidden="true" className="mt-px size-3.5 shrink-0 text-success" />
                  {feature}
                </li>
              ))}
          </ul>
        </label>
      ))}
    </RadioGroup>
  );
}

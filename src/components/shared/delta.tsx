import { ArrowDownRightIcon, ArrowUpRightIcon, MinusIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Badge } from "@/components/ui/badge";
import { signedPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface DeltaProps {
  /** Change as a ratio: 0.104 prints "+10.4%". */
  value: number;
  /** Down is good (costs, churn): flips the green / red meaning, not the arrow. */
  invert?: boolean;
  className?: string;
  /** Decimal places, default 1. */
  digits?: number;
}

/**
 * Period-over-period change chip: green up, red down, neutral at zero.
 *
 * @example
 * <Delta value={change(thisMonth.revenue, lastMonth.revenue)} />
 * <Delta value={change(costs, lastCosts)} invert />
 */
export function Delta({ value, invert = false, className, digits = 1 }: DeltaProps): ReactElement {
  // Judge the number that is printed, so a change of +0.04% reads as flat instead of "up 0.0%".
  const rounded = Number((value * 100).toFixed(digits));
  const Icon = rounded > 0 ? ArrowUpRightIcon : rounded < 0 ? ArrowDownRightIcon : MinusIcon;
  const variant = rounded === 0 ? "secondary" : rounded > 0 !== invert ? "success" : "error";

  return (
    // Middle-aligned so the chip sits on the text line whatever it starts with.
    <Badge className={cn("nums gap-0.5 align-middle", className)} variant={variant}>
      <Icon aria-hidden="true" />
      {/* A true minus sign: unlike the hyphen it is as wide as "+" in tabular figures, so chips line up. */}
      {signedPercent(rounded / 100, digits).replace("-", "−")}
    </Badge>
  );
}

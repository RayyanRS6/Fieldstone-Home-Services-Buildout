import type { ReactElement } from "react";
import { money, moneyCompact } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface MoneyProps {
  /** Amount in USD. */
  value: number;
  /** Show cents: $12,480.50. Ignored when `compact` is set. */
  cents?: boolean;
  /** $34.1K · $1.25M, for tight spots such as stat tiles and chips. */
  compact?: boolean;
  className?: string;
}

/**
 * A dollar amount, formatted like everywhere else and set in tabular figures.
 *
 * @example
 * <Money value={job.revenue} />
 * <Money value={expense.amount} cents className="font-medium" />
 * <Money value={company.mrr} compact />
 */
export function Money({ value, cents = false, compact = false, className }: MoneyProps): ReactElement {
  return (
    <span className={cn("nums whitespace-nowrap", className)}>
      {compact ? moneyCompact(value) : money(value, { cents })}
    </span>
  );
}

export interface MoneyRangeProps {
  low: number;
  high: number;
  className?: string;
}

/**
 * A price range, e.g. the estimator's "$6,200 – $7,400".
 *
 * @example
 * <MoneyRange low={result.low} high={result.high} className="font-semibold text-brand" />
 */
export function MoneyRange({ low, high, className }: MoneyRangeProps): ReactElement {
  return (
    <span className={cn("nums whitespace-nowrap", className)}>
      {money(low)} – {money(high)}
    </span>
  );
}

/**
 * The pieces every view of the running estimate shares: the animated range,
 * the "+$1,200" highlight and the itemised lines.
 */
import { ClockIcon, RefreshCwIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { ReactElement } from "react";
import { NumberTicker } from "@/components/shared/number-ticker";
import { BASE_LINE_ID } from "@/lib/calculator";
import { money } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CalcLine } from "@/types";
import { EASE_OUT_QUINT, signedMoney } from "./estimator-lib";
import type { PriceFlash } from "./use-price-flash";

/** "$6,150 – $7,520", both ends rolling to their new values. */
export function PriceRange({ low, high, className }: { low: number; high: number; className?: string }): ReactElement {
  if (low === high) {
    return <NumberTicker className={cn("whitespace-nowrap", className)} format={money} value={low} />;
  }
  return (
    <span className={cn("inline-flex flex-wrap items-baseline gap-x-[0.3em] whitespace-nowrap", className)}>
      <NumberTicker format={money} value={low} />
      <span aria-hidden className="text-muted-foreground/70">
        –
      </span>
      <span className="sr-only">to</span>
      <NumberTicker format={money} value={high} />
    </span>
  );
}

/** The change a selection just made, held for a moment next to the price. Announced politely. */
export function PriceFlashPill({
  flash,
  compact = false,
  className,
}: {
  flash: PriceFlash | undefined;
  /** Small enough to sit on a line of meta text. */
  compact?: boolean;
  className?: string;
}): ReactElement {
  return (
    <span aria-live="polite" className={cn("inline-flex", className)}>
      <AnimatePresence initial={false} mode="popLayout">
        {flash && (
          <motion.span
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className={cn(
              "nums inline-flex items-center rounded-full bg-tenant/10 font-semibold text-foreground ring-1 ring-tenant/25 ring-inset dark:bg-tenant/20",
              compact ? "h-4.5 px-1.5 text-[11px]" : "h-6 px-2 text-xs",
            )}
            exit={{ opacity: 0, scale: 0.96 }}
            initial={{ opacity: 0, scale: 0.9, y: 4 }}
            key={flash.amount < 0 ? "down" : "up"}
            transition={{ duration: 0.2, ease: EASE_OUT_QUINT }}
          >
            <span className="sr-only">Price change: </span>
            {signedMoney(flash.amount)}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}

/**
 * The customer's selections as estimate lines — label, the math behind it,
 * amount — base line first. Lines slide in and out as answers change.
 */
export function EstimateLines({ lines, className }: { lines: CalcLine[]; className?: string }): ReactElement {
  return (
    <ul className={cn("flex flex-col", className)}>
      <AnimatePresence initial={false}>
        {lines.map((line) => (
          <motion.li
            animate={{ height: "auto", opacity: 1 }}
            className="overflow-hidden"
            exit={{ height: 0, opacity: 0 }}
            initial={{ height: 0, opacity: 0 }}
            key={line.id}
            layout="position"
            transition={{ duration: 0.22, ease: EASE_OUT_QUINT }}
          >
            <div className="flex items-start justify-between gap-4 py-2">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span
                  className={cn(
                    "text-pretty text-sm leading-5",
                    line.id === BASE_LINE_ID ? "font-medium" : "text-foreground/90",
                  )}
                >
                  {line.label}
                </span>
                {line.detail && <span className="nums text-muted-foreground text-xs leading-4">{line.detail}</span>}
              </div>
              <span className="nums shrink-0 whitespace-nowrap font-medium text-sm leading-5">{money(line.amount)}</span>
            </div>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}

/** "Prices update as you choose · Typical job: 1–2 days" */
export function EstimateNote({ duration, className }: { duration: string; className?: string }): ReactElement {
  return (
    <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-1.5 text-muted-foreground text-xs", className)}>
      <span className="inline-flex items-center gap-1.5">
        <RefreshCwIcon aria-hidden="true" className="size-3.5 text-tenant" />
        Prices update as you choose
      </span>
      <span className="inline-flex items-center gap-1.5">
        <ClockIcon aria-hidden="true" className="size-3.5" />
        Typical job: {duration}
      </span>
    </div>
  );
}

import { ChevronUpIcon } from "lucide-react";
import { type ReactElement, type ReactNode, useState } from "react";
import { ResponsiveSheet } from "@/components/shared/responsive-sheet";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CalcResult, CalcService } from "@/types";
import { EstimateBreakdown } from "./estimate-panel";
import { tenantStyle, useEstimatorContext } from "./estimator-context";
import { NARROW_BAR_HIDDEN, type ShownEstimate } from "./estimator-lib";
import { PriceFlashPill, PriceRange } from "./estimate-parts";
import type { PriceFlash } from "./use-price-flash";

export interface PriceBarProps {
  service: CalcService;
  result: CalcResult;
  /** The range to show for `result` (the flow's `shown`); without it, the result's own. */
  shown?: ShownEstimate;
  flash?: PriceFlash;
  /** The step's primary action (the summary's "Send"). Without one the bar offers the breakdown. */
  action?: ReactNode;
  embedded?: boolean;
  className?: string;
}

/**
 * The running estimate pinned to the bottom of narrow screens: the range,
 * what the last choice did to it, and the full breakdown one tap away.
 */
export function PriceBar({
  service,
  result,
  shown,
  flash,
  action,
  embedded = false,
  className,
}: PriceBarProps): ReactElement {
  const { company } = useEstimatorContext();
  const [open, setOpen] = useState(false);
  const range = shown ?? result;

  return (
    <div
      className={cn(
        "sticky bottom-0 z-20 -mx-4 mt-8 border-t bg-background/92 backdrop-blur-lg",
        !embedded && "pb-safe sm:-mx-6",
        className,
      )}
      data-slot="estimator-price-bar"
    >
      <div className="flex min-h-16 items-center gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
          {/* The last change rides on the label line, so the range keeps the full width. */}
          <span className="flex h-4.5 items-center gap-2 text-muted-foreground text-xs">
            Your estimate
            <PriceFlashPill compact flash={flash} />
          </span>
          <button
            aria-haspopup="dialog"
            className="group relative -mx-1.5 flex max-w-full cursor-pointer items-center gap-1 rounded-md px-1.5 text-left outline-none transition-colors pointer-coarse:after:absolute pointer-coarse:after:-inset-y-2 pointer-coarse:after:inset-x-0 hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-tenant"
            onClick={() => setOpen(true)}
            type="button"
          >
            <PriceRange
              className="flex-nowrap font-semibold text-lg leading-7 tracking-tight"
              high={range.high}
              low={range.low}
            />
            <ChevronUpIcon
              aria-hidden="true"
              className={cn(
                "size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-(--ease-out-quint) group-hover:-translate-y-0.5",
                // Beside the summary's "Send estimate" on the narrowest phones (360 px) a five-digit range needs the
                // room; the breakdown it opens is on that screen anyway, and the range itself stays the button.
                action && NARROW_BAR_HIDDEN,
              )}
            />
            <span className="sr-only">Show the breakdown</span>
          </button>
        </div>
        {action ?? (
          <Button className="shrink-0" onClick={() => setOpen(true)} variant="outline">
            Details
          </Button>
        )}
      </div>

      <ResponsiveSheet description={service.name} onOpenChange={setOpen} open={open} title="Your estimate">
        {/* The sheet is portaled out of the flow: bring the company's colour along. */}
        <div style={tenantStyle(company)}>
          <EstimateBreakdown result={result} service={service} shown={shown} />
        </div>
      </ResponsiveSheet>
    </div>
  );
}

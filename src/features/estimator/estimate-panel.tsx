import type { ReactElement } from "react";
import { NumberTicker } from "@/components/shared/number-ticker";
import { SectionCard } from "@/components/shared/section-card";
import { money } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CalcResult, CalcService } from "@/types";
import { EstimateLines, EstimateNote, PriceFlashPill, PriceRange } from "./estimate-parts";
import type { ShownEstimate } from "./estimator-lib";
import type { PriceFlash } from "./use-price-flash";

export interface EstimateBreakdownProps {
  service: CalcService;
  result: CalcResult;
  /** The range to show for `result` (the flow's `shown`); without it, the result's own. */
  shown?: ShownEstimate;
}

/** Range, most-likely total and the itemised lines — the body of the side card and of the phone drawer. */
export function EstimateBreakdown({ service, result, shown }: EstimateBreakdownProps): ReactElement {
  const range = shown ?? { low: result.low, high: result.high, starting: false };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <PriceRange className="font-semibold text-[1.625rem] leading-9 tracking-tight" high={range.high} low={range.low} />
        {range.starting ? (
          // The answers so far come to less than any finished job: the range is where this job starts.
          <p className="text-muted-foreground text-sm">Starting price for this project</p>
        ) : (
          <p className="text-muted-foreground text-sm">
            Most likely around{" "}
            <NumberTicker className="font-medium text-foreground" format={money} value={result.total} />
          </p>
        )}
      </div>
      <EstimateLines className="-my-2 border-t pt-2" lines={result.lines} />
      <EstimateNote duration={service.duration} />
    </div>
  );
}

/** The sticky "Your estimate" card beside the questions on wide screens; the last change flashes in its header. */
export function EstimatePanel({
  service,
  result,
  shown,
  flash,
  className,
}: EstimateBreakdownProps & { flash?: PriceFlash; className?: string }): ReactElement {
  return (
    <SectionCard
      action={<PriceFlashPill flash={flash} />}
      className={cn("animate-enter", className)}
      description={service.name}
      title="Your estimate"
    >
      <EstimateBreakdown result={result} service={service} shown={shown} />
    </SectionCard>
  );
}

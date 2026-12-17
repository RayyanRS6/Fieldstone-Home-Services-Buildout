import { EyeOffIcon } from "lucide-react";
import type { ReactElement } from "react";
import { SectionCard } from "@/components/shared/section-card";
import { ToneBadge } from "@/components/shared/status-badge";
import type { EstimateTotals } from "@/lib/estimate";
import { money, percent } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CUSTOM_COST_RATIO } from "../lib/lines";
import { MARGIN_HEALTH, MARGIN_THRESHOLDS, type MarginHealth, marginHealth } from "../lib/margin";

const FILL: Record<MarginHealth, string> = {
  healthy: "bg-success",
  watch: "bg-warning",
  low: "bg-destructive",
};

interface ProfitabilityProps {
  totals: EstimateTotals;
  /** Hand-written lines, whose cost is assumed rather than known. */
  customLines?: number;
}

/** Something to compute a margin from: a price left after the discount. */
function isPriced(totals: EstimateTotals): boolean {
  return totals.subtotal - totals.discount > 0;
}

export function InternalNote({ className }: { className?: string }): ReactElement {
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <EyeOffIcon aria-hidden="true" className="size-3.5 shrink-0" />
      Internal — not shown to the customer
    </span>
  );
}

function HealthBadge({ totals }: { totals: EstimateTotals }): ReactElement | null {
  if (!isPriced(totals)) return null;
  const meta = MARGIN_HEALTH[marginHealth(totals.margin)];
  return (
    <ToneBadge dot tone={meta.tone}>
      {meta.label}
    </ToneBadge>
  );
}

/** Margin on a 0–60% track with the 25% and 40% lines marked. */
function MarginMeter({ margin }: { margin: number }): ReactElement {
  const health = marginHealth(margin);
  const scale = 0.6;
  const width = Math.min(Math.max(margin / scale, 0), 1) * 100;
  return (
    <div className="flex flex-col gap-1.5">
      <div
        aria-label="Gross margin"
        aria-valuemax={100}
        aria-valuemin={0}
        aria-valuenow={Math.round(Math.max(margin, 0) * 100)}
        aria-valuetext={`${percent(margin, 1)}, ${MARGIN_HEALTH[health].label.toLowerCase()}`}
        className="relative h-1.5 overflow-hidden rounded-full bg-foreground/8"
        role="meter"
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width,background-color] duration-300 ease-(--ease-out-quint) motion-reduce:transition-none",
            FILL[health],
          )}
          style={{ width: `${width}%` }}
        />
        {[MARGIN_THRESHOLDS.watch, MARGIN_THRESHOLDS.healthy].map((mark) => (
          <span
            aria-hidden="true"
            className="absolute inset-y-0 w-px bg-background"
            key={mark}
            style={{ left: `${(mark / scale) * 100}%` }}
          />
        ))}
      </div>
      <div aria-hidden="true" className="relative h-4 text-[11px] text-muted-foreground leading-4">
        <span className="absolute left-0">0%</span>
        {[MARGIN_THRESHOLDS.watch, MARGIN_THRESHOLDS.healthy].map((mark) => (
          <span className="absolute -translate-x-1/2" key={mark} style={{ left: `${(mark / scale) * 100}%` }}>
            {percent(mark)}
          </span>
        ))}
      </div>
    </div>
  );
}

function Figures({ totals, customLines = 0 }: ProfitabilityProps): ReactElement {
  const priced = isPriced(totals);
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-3 gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <dt className="text-muted-foreground text-xs">Cost</dt>
          <dd className="nums truncate font-medium text-sm">{money(totals.cost)}</dd>
        </div>
        <div className="flex min-w-0 flex-col gap-0.5">
          <dt className="text-muted-foreground text-xs">Gross profit</dt>
          <dd className="nums truncate font-medium text-sm">{priced ? money(totals.profit) : "—"}</dd>
        </div>
        <div className="flex min-w-0 flex-col gap-0.5">
          <dt className="text-muted-foreground text-xs">Margin</dt>
          <dd className="nums truncate font-medium text-sm">{priced ? percent(totals.margin, 1) : "—"}</dd>
        </div>
      </dl>
      {priced ? (
        <MarginMeter margin={totals.margin} />
      ) : (
        <p className="text-muted-foreground text-xs">Add priced lines to see the margin.</p>
      )}
      {customLines > 0 && (
        <p className="text-pretty text-muted-foreground text-xs">
          {customLines === 1 ? "A custom line is" : `${customLines} custom lines are`} costed at{" "}
          {percent(CUSTOM_COST_RATIO)} of {customLines === 1 ? "its" : "their"} price.
        </p>
      )}
    </div>
  );
}

/** The rail card on the estimate page. */
export function ProfitabilityCard({ totals, customLines, className }: ProfitabilityProps & { className?: string }): ReactElement {
  return (
    <SectionCard
      action={<HealthBadge totals={totals} />}
      className={className}
      footer={<InternalNote />}
      title="Profitability"
    >
      <Figures customLines={customLines} totals={totals} />
    </SectionCard>
  );
}

/** The same block set into the builder's summary: a quiet inset, so it reads as a different audience. */
export function ProfitabilityInset({ totals, customLines, className }: ProfitabilityProps & { className?: string }): ReactElement {
  return (
    <section
      aria-label="Profitability (internal)"
      className={cn("flex flex-col gap-3 rounded-xl border border-dashed bg-muted/48 p-4", className)}
    >
      <div className="flex flex-col gap-0.5">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-semibold text-sm leading-5">Profitability</h3>
          <HealthBadge totals={totals} />
        </div>
        <InternalNote className="text-muted-foreground text-xs" />
      </div>
      <Figures customLines={customLines} totals={totals} />
    </section>
  );
}

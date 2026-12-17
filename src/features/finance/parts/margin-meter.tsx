import type { CSSProperties, ReactElement } from "react";
import { MARGIN_HEALTH, type MarginHealth, marginHealth } from "@/features/finance/labels";
import { percent } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Healthy margins read as plain text; only the ones worth a look take a colour. */
const TEXT_TONE: Record<MarginHealth, string> = {
  healthy: "text-foreground",
  watch: "text-warning-foreground",
  low: "text-destructive-foreground",
};

/** The profit series' colour in the trend chart. */
const NEUTRAL_BAR = "var(--chart-4)";

export interface MarginMeterProps {
  /** Ratio (0.42 = 42%); undefined prints a dash. */
  margin: number | undefined;
  /**
   * `health` tones a job's gross margin: green from 40%, amber from 25%, red below.
   * `neutral` is for net margins after overhead, which those thresholds do not describe — only a loss is red. It
   * prints one decimal ("12.4%"), as every net margin does on the dashboard, Finance and Reports.
   */
  tone?: "health" | "neutral";
  /** Width of the bar: `sm` for dense lists, `md` for tables. */
  size?: "sm" | "md";
  className?: string;
}

/**
 * A margin as a short bar and its percentage. The bar is drawn on a 0–100%
 * scale, so a loss shows an empty bar beside a red figure.
 */
export function MarginMeter({ margin, tone = "health", size = "md", className }: MarginMeterProps): ReactElement {
  if (margin === undefined) {
    return <span className={cn("text-muted-foreground", className)}>—</span>;
  }
  const health = marginHealth(margin);
  const color = tone === "health" ? MARGIN_HEALTH[health].color : NEUTRAL_BAR;
  const text = tone === "health" ? TEXT_TONE[health] : margin < 0 ? TEXT_TONE.low : "text-foreground";
  const fill = Math.min(1, Math.max(0, margin));
  return (
    <span className={cn("inline-flex items-center justify-end gap-2.5", className)}>
      <span
        aria-hidden="true"
        className={cn("h-1.5 shrink-0 overflow-hidden rounded-full bg-muted", size === "sm" ? "w-10" : "w-14")}
      >
        <span
          className="block h-full w-(--fill) rounded-full transition-[width] duration-500 ease-(--ease-out-quint) motion-reduce:transition-none starting:w-0"
          style={{ "--fill": `${fill * 100}%`, backgroundColor: color } as CSSProperties}
        />
      </span>
      <span className={cn("nums min-w-10 text-right font-medium", text)}>
        {percent(margin, tone === "neutral" ? 1 : 0)}
      </span>
    </span>
  );
}

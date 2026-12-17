import type { LucideIcon } from "lucide-react";
import { type ReactElement, type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
// Imported from its file, not the kit's index: the index also pulls in the recharts charts.
import { Sparkline } from "@/components/charts/sparkline";
import { Delta } from "@/components/shared/delta";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface StatCardProps {
  label: ReactNode;
  /** Already formatted: "$84,200", "38%", `<Money value={…} />`. */
  value: ReactNode;
  /** Change vs the previous period as a ratio (0.104 = +10.4%). */
  delta?: number;
  /** Muted text after the delta chip, e.g. "vs last month". */
  deltaLabel?: ReactNode;
  icon?: LucideIcon;
  /** Extra muted line under the value, e.g. "12 open · $84K weighted". */
  hint?: ReactNode;
  /** Recent values, oldest first, drawn as a sparkline when there is room. */
  trend?: number[];
  /** Down is good (costs, response time): flips the delta's colour. */
  invertDelta?: boolean;
  /** Makes the whole tile a link. Build it with `paths`. */
  href?: string;
  /**
   * `sm` is the quieter tile for a second row of stats under the headline ones:
   * the value stays text-2xl and the delta chip sits beside it — or under it
   * while the tile is narrower than 12rem (a phone's two-up grid), so a row of
   * tiles never mixes the two. The tile measures its own width: give it a grid cell.
   */
  size?: "default" | "sm" | "compact";
  className?: string;
}

/**
 * The trend line takes the colour of the Delta chip beside it, by the same
 * rule: flat when the change rounds to 0.0%, and `invert` swaps which way is good.
 */
function trendColor(delta: number | undefined, invert: boolean): string {
  const rounded = delta === undefined ? 0 : Number((delta * 100).toFixed(1));
  if (rounded === 0) return "var(--muted-foreground)";
  return rounded > 0 !== invert ? "var(--success)" : "var(--destructive)";
}

const LINK_FEEDBACK =
  "outline-none transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--card),var(--foreground)_3%)] focus-visible:ring-2 focus-visible:ring-ring";

/**
 * KPI tile: label, big value, change vs the previous period and an optional sparkline.
 *
 * @example
 * <StatCard
 *   label="Revenue this month"
 *   value={money(revenue)}
 *   delta={change(revenue, lastMonth)}
 *   deltaLabel="vs last month"
 *   icon={CircleDollarSignIcon}
 *   trend={analytics.monthly.map((m) => m.revenue)}
 *   href={paths.app.finance}
 * />
 */
export function StatCard({
  href,
  size = "default",
  className,
  label,
  value,
  delta,
  deltaLabel,
  icon: Icon,
  hint,
  trend,
  invertDelta = false,
}: StatCardProps): ReactElement {
  const inlineDelta = size === "sm";
  const hasDeltaRow = delta !== undefined || Boolean(deltaLabel);

  return (
    <Card
      className={cn(
        "min-w-0",
        size === "compact" ? "gap-1.5 px-4 py-3" : "gap-3 p-4 sm:p-5",
        href && LINK_FEEDBACK,
        className,
      )}
      render={href ? <Link to={href} /> : undefined}
    >
      <div className="@container flex items-start justify-between gap-3">
        <span className="min-w-0 text-pretty font-medium text-[13px] text-muted-foreground leading-5">{label}</span>
        {Icon && (
          <span
            aria-hidden="true"
            className="hidden size-7 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground @[10rem]:flex"
          >
            <Icon className="size-4" />
          </span>
        )}
      </div>
      <div className="@container flex items-center gap-3">
        <div
          className={cn(
            "flex min-w-0 flex-col gap-2",
            inlineDelta &&
              "items-start @[12rem]:flex-row @[12rem]:flex-wrap @[12rem]:items-center @[12rem]:gap-x-2.5 @[12rem]:gap-y-1.5",
          )}
        >
          <span
            className={cn(
              "nums font-semibold text-xl text-foreground leading-tight tracking-tight",
              size !== "compact" && "@[9rem]:text-2xl",
              size === "default" && "@[12rem]:text-[28px]",
            )}
          >
            {value}
          </span>
          {hasDeltaRow && (
            // Wraps rather than truncates: in a narrow tile "vs last month" drops under the chip.
            <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-muted-foreground text-xs leading-5">
              {delta !== undefined && <Delta invert={invertDelta} value={delta} />}
              {deltaLabel && <span className="min-w-0">{deltaLabel}</span>}
            </span>
          )}
        </div>
        {trend && trend.length > 1 && (
          // Its own size container too: the sparkline only appears when at least 3.5rem is left over.
          <div
            aria-hidden="true"
            className="@container ms-auto min-w-0 max-w-24 flex-1 self-end"
            data-slot="stat-trend"
          >
            {/* The chart kit's sparkline, so a tile's trend reads like every other small trend in the app. */}
            <Sparkline
              className="hidden @[3.5rem]:block"
              color={trendColor(delta, invertDelta)}
              data={trend}
              fill
              height={36}
            />
          </div>
        )}
      </div>
      {hint && <span className="-mt-1 text-pretty text-muted-foreground text-xs leading-4">{hint}</span>}
    </Card>
  );
}

/** Span an odd last tile only while the grid is two columns wide. */
const STRIP_ROW: Record<number, string> = {
  3: "@2xl:grid-cols-3 @max-2xl:*:last:col-span-2",
  4: "@4xl:grid-cols-4",
  5: "@[70rem]:grid-cols-5 @max-[70rem]:*:last:col-span-2",
  6: "@2xl:grid-cols-3 @[74rem]:grid-cols-6",
};

/** A sparkline needs this much room beside its value (3.5rem). */
const TREND_MIN_WIDTH = 56;

/**
 * Whether every cell of the strip has room for its sparkline. A strip shows
 * all of its trends or none: some cells with a line and some without reads as
 * broken. Measured, because what is left depends on how wide each value is.
 *
 * The lines stay hidden until the first measurement, which a ResizeObserver
 * delivers right after layout: measuring in a layout effect forced a whole
 * extra layout of the page before its first paint (~1 s on a throttled phone).
 */
function useTrendsFit(ref: RefObject<HTMLElement | null>, trendCount: number): boolean {
  const [fit, setFit] = useState(false);
  useEffect(() => {
    const root = ref.current;
    if (!root || trendCount === 0) return undefined;
    const slots = [...root.querySelectorAll<HTMLElement>("[data-slot=stat-trend]")];
    // Reports once on observe, then whenever a slot's room changes: a resize, or the web font swapping
    // in and changing every value's width at once. Layout is clean when it calls, so reading is cheap.
    const observer = new ResizeObserver(() => {
      setFit(slots.every((slot) => slot.getBoundingClientRect().width >= TREND_MIN_WIDTH));
    });
    for (const slot of slots) observer.observe(slot);
    return () => observer.disconnect();
  }, [ref, trendCount]);
  return fit;
}

export interface StatStripProps {
  /** Two to six stats read best. */
  items: StatCardProps[];
  size?: StatCardProps["size"];
  className?: string;
}

/**
 * Independent cards in a responsive grid. An odd last card fills the remaining row.
 * Each row shares label, value and hint tracks so wrapped labels keep neighboring values aligned.
 * Sparklines show on every cell or on none.
 *
 * @example
 * <StatStrip
 *   items={[
 *     { label: "New leads", value: number(leads), delta: 0.12, deltaLabel: "vs last month" },
 *     { label: "Estimates sent", value: number(sent), delta: -0.04, deltaLabel: "vs last month" },
 *     { label: "Win rate", value: percent(winRate), delta: 0.03, deltaLabel: "vs last month" },
 *     { label: "Avg. job value", value: money(avg), delta: 0.08, deltaLabel: "vs last month" },
 *   ]}
 * />
 */
export function StatStrip({ items, size, className }: StatStripProps): ReactElement {
  const count = items.length;
  const gridRef = useRef<HTMLDivElement>(null);
  const trendsFit = useTrendsFit(gridRef, items.filter((item) => item.trend && item.trend.length > 1).length);

  return (
    <div className={cn("@container min-w-0", className)}>
      <div
        className={cn(
          "grid gap-3 @4xl:gap-4",
          count > 1 && "grid-cols-2",
          STRIP_ROW[count],
          // One cell short of room hides the trend line on all of them (the slots keep their width to be measured).
          !trendsFit && "[&_[data-slot=stat-trend]_[data-slot=sparkline]]:hidden",
        )}
        ref={gridRef}
      >
        {items.map((item, index) => (
          <StatCard
            key={index}
            size={size}
            {...item}
            className={cn("row-span-3 grid grid-rows-subgrid", item.className)}
          />
        ))}
      </div>
    </div>
  );
}

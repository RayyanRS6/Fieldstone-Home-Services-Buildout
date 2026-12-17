import { number } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface HeatStripCell {
  /** What the cell stands for — shown in its tooltip ("Mon, Dec 1"). */
  label: string;
  value: number;
}

export interface HeatStripProps {
  cells: readonly HeatStripCell[];
  /** Value drawn at full strength. Defaults to the largest value. */
  max?: number;
  /** Any CSS colour (default: the brand chart colour). */
  color?: string;
  /** Formats the value in each cell's tooltip. */
  format?: (value: number) => string;
  /** Lay the cells out as a grid of square cells with this many columns instead of one strip. */
  columns?: number;
  className?: string;
}

/**
 * A strip (or grid) of small rounded cells whose strength encodes a value —
 * a technician's utilisation per day, leads per day for a month. Pure CSS;
 * every cell has a native tooltip.
 *
 * @example
 * <HeatStrip cells={analytics.daily.map((d) => ({ label: d.label, value: d.leads }))} />
 * <HeatStrip columns={7} color="var(--chart-4)" cells={utilisation} format={(v) => `${v}%`} max={100} />
 */
export function HeatStrip({
  cells,
  max,
  color = "var(--chart-1)",
  format = number,
  columns,
  className,
}: HeatStripProps): React.ReactElement {
  const peak = max ?? Math.max(0, ...cells.map((cell) => cell.value));
  const summary =
    cells.length > 0
      ? `${cells.length} values, ${cells[0].label} to ${cells[cells.length - 1].label}`
      : "No values";

  // A long strip trades gap for cell width, so 90 days still read on a phone.
  const stripGap = cells.length > 45 ? 1 : cells.length > 20 ? 2 : 3;

  return (
    <div
      aria-label={summary}
      className={cn(columns ? "grid gap-1" : "flex", className)}
      data-slot="heat-strip"
      role="img"
      style={columns ? { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` } : { gap: stripGap }}
    >
      {cells.map((cell, index) => {
        const ratio = peak > 0 ? Math.min(1, Math.max(0, cell.value / peak)) : 0;
        return (
          <span
            className={cn(
              "overflow-hidden bg-foreground/6 ring-foreground/25 ring-offset-1 ring-offset-card hover:ring-1",
              columns ? "aspect-square rounded-[4px]" : "h-7 min-w-0 flex-1 rounded-[3px]",
            )}
            // Cells are positional: the strip is a fixed sequence of periods.
            key={index}
            title={`${cell.label}: ${format(cell.value)}`}
          >
            <span
              className="block size-full"
              style={{ backgroundColor: color, opacity: ratio > 0 ? 0.16 + ratio * 0.84 : 0 }}
            />
          </span>
        );
      })}
    </div>
  );
}

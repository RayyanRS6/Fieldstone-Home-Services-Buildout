/**
 * The chart palette and the inline legend — no recharts here, so screens that
 * only need a colour or a legend next to pure-CSS charts (BarList, HeatStrip)
 * can import this file directly without loading the recharts chunk.
 */
import { cn } from "@/lib/utils";

/** The theme-aware chart palette: brand, ink, soft neutral, teal, violet. */
export const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
] as const;

/** Palette colour for the nth series (cycles after five). */
export function chartColor(index: number): string {
  return CHART_COLORS[index % CHART_COLORS.length];
}

export interface ChartLegendItem {
  label: string;
  /** Any CSS colour. */
  color: string;
  /** Optional already-formatted value shown after the label. */
  value?: string;
}

/**
 * Small inline legend: swatch, label and an optional value. Wraps on narrow cards.
 *
 * @example
 * <ChartLegend
 *   items={[
 *     { label: "Revenue", color: "var(--chart-1)", value: "$148.2K" },
 *     { label: "Expenses", color: "var(--chart-2)" },
 *   ]}
 * />
 */
export function ChartLegend({
  items,
  className,
}: {
  items: readonly ChartLegendItem[];
  className?: string;
}): React.ReactElement {
  return (
    <ul
      className={cn("flex flex-wrap items-center gap-x-4 gap-y-1.5 text-muted-foreground text-xs", className)}
      data-slot="chart-legend"
    >
      {items.map((item) => (
        <li className="flex items-center gap-1.5" key={item.label}>
          <span aria-hidden className="size-2 shrink-0 rounded-[3px]" style={{ backgroundColor: item.color }} />
          <span>{item.label}</span>
          {item.value != null && <span className="nums font-medium text-foreground">{item.value}</span>}
        </li>
      ))}
    </ul>
  );
}

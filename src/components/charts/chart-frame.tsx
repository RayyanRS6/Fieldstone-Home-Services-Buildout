/**
 * Chart kit core: the responsive frame, the tooltip card, the legend and the
 * axis / grid language every chart in this folder shares.
 *
 * `@/components/charts` is the only place in the app that imports recharts.
 */
/* oxlint-disable react/only-export-components -- the kit's shared axis defaults and scale helpers live next to the frame by design; the chart files that import them stay refresh boundaries */
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { ResponsiveContainer } from "recharts";
import type { TooltipContentProps } from "recharts";
import { cn } from "@/lib/utils";
import { chartColor } from "./legend";

/* ── Series & palette ──────────────────────────────────────────────────── */

/** One plotted series: which property of a data row to read, and how to name / colour it. */
export interface ChartSeries {
  /** Property of each data row that holds this series' number. */
  key: string;
  /** Human label for legends and tooltips. */
  label: string;
  /** Any CSS colour. Defaults to the chart palette, in order. */
  color?: string;
  /** AreaTrend only: "line" draws this series as a plain line over the filled areas (a profit line over revenue and costs). */
  variant?: "area" | "line";
}

/** A series with its colour decided. */
export type ResolvedSeries = Required<Omit<ChartSeries, "variant">> & Pick<ChartSeries, "variant">;

// The palette and the legend live in ./legend (no recharts), so pure-CSS chart screens can skip the recharts chunk.
export { CHART_COLORS, ChartLegend, type ChartLegendItem, chartColor } from "./legend";

/**
 * Fills in palette colours and keeps the result referentially stable while the
 * contents are unchanged — `series={[…]}` is usually written inline, and a new
 * array on every render would make recharts recompute the whole chart.
 */
export function useResolvedSeries(series: readonly ChartSeries[]): ResolvedSeries[] {
  const serialized = JSON.stringify(
    series.map((item, index) => ({
      color: item.color ?? chartColor(index),
      key: item.key,
      label: item.label,
      variant: item.variant,
    })),
  );
  return useMemo(() => JSON.parse(serialized) as ResolvedSeries[], [serialized]);
}

/** A DOM-safe id for gradients and clip paths (`useId` output is not always a valid CSS ident). */
export function useChartId(prefix: string): string {
  return `${prefix}-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
}

/* ── Shared axis / grid / tooltip language ─────────────────────────────── */

/** Tick label size in px. */
export const CHART_FONT_SIZE = 11;

const AXIS_TICK = { fill: "var(--muted-foreground)", fontSize: CHART_FONT_SIZE } as const;

/** Gap between a value-axis label and the plot. */
const VALUE_AXIS_TICK_MARGIN = 8;

/** Category axis along the bottom: no axis line, quiet evenly spaced labels. */
export const X_AXIS_PROPS = {
  axisLine: false,
  fontSize: CHART_FONT_SIZE,
  height: 26,
  interval: "equidistantPreserveEnd",
  minTickGap: 16,
  tick: AXIS_TICK,
  tickLine: false,
  tickMargin: 10,
  tickSize: 0,
} as const;

/** Axis on the left: no axis line, right-aligned labels. */
export const Y_AXIS_PROPS = {
  axisLine: false,
  fontSize: CHART_FONT_SIZE,
  interval: 0,
  tick: AXIS_TICK,
  tickLine: false,
  tickMargin: VALUE_AXIS_TICK_MARGIN,
  tickSize: 0,
} as const;

/** Hairline grid in the chart-grid token. Pair with `vertical={false}` or `horizontal={false}`. */
export const GRID_PROPS = {
  stroke: "var(--chart-grid)",
  strokeWidth: 1,
  syncWithTicks: true,
} as const;

/** A firmer baseline at zero, drawn only when a chart dips below it. Sits under the series. */
export const ZERO_LINE = { stroke: "var(--faint)", strokeWidth: 1, zIndex: -50 } as const;

/** Vertical hover line for line and area charts. */
export const LINE_CURSOR = { stroke: "var(--faint)", strokeWidth: 1 } as const;

/** Soft band behind the hovered category of a bar chart. */
export const BAND_CURSOR = { fill: "var(--muted)", stroke: "none" } as const;

/** Tooltip behaviour: follows the pointer instantly and never traps it. */
export const TOOLTIP_PROPS = {
  allowEscapeViewBox: { x: false, y: false },
  isAnimationActive: false,
  offset: 14,
  wrapperStyle: { outline: "none", pointerEvents: "none", zIndex: 10 },
} as const;

/** Entrance timing shared by every series. */
export const SERIES_ANIMATION = {
  animationBegin: 0,
  animationDuration: 700,
  animationEasing: "ease-out",
} as const;

/** Long enough for the entrance to finish before animations are switched off. */
const ENTRANCE_WINDOW_MS = SERIES_ANIMATION.animationDuration + 400;

/* ── Scale helpers ─────────────────────────────────────────────────────── */

const NICE_STEPS = [1, 2, 2.5, 5, 10] as const;

/** Trims binary float noise (0.30000000000000004 → 0.3). */
function tidy(value: number): number {
  return Number(value.toPrecision(12));
}

/**
 * Round axis ticks (steps of 1, 2, 2.5 or 5 × 10ⁿ) that cover the data and always
 * include zero. Picks the finest step that fits in `maxTicks`.
 */
export function niceTicks(
  min: number,
  max: number,
  options: { maxTicks?: number; integers?: boolean } = {},
): number[] {
  const { maxTicks = 6, integers = false } = options;
  const low = Math.min(0, Number.isFinite(min) ? min : 0);
  const high = Number.isFinite(max) && max > low ? max : low + 1;
  const budget = Math.max(2, maxTicks);

  let magnitude = 10 ** Math.floor(Math.log10((high - low) / (budget - 1)));
  for (;;) {
    for (const base of NICE_STEPS) {
      const step = tidy(base * magnitude);
      if (integers && !Number.isInteger(step)) continue;
      const first = Math.floor(low / step + 1e-9);
      const last = Math.ceil(high / step - 1e-9);
      if (last - first + 1 <= budget) {
        return Array.from({ length: last - first + 1 }, (_, index) => tidy((first + index) * step));
      }
    }
    magnitude *= 10;
  }
}

/** How many gridlines a plot of this size can carry without feeling busy. */
export function tickBudget(pixels: number): number {
  return Math.min(6, Math.max(3, Math.floor(pixels / 44) + 1));
}

/** Reads a numeric cell from a data row; anything that is not a finite number counts as zero. */
export function readNumber(row: object, key: string): number {
  const value = (row as Record<string, unknown>)[key];
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/** Smallest and largest value the value axis has to show (per-row sums when stacked). */
export function valueExtent(
  data: readonly object[],
  keys: readonly string[],
  stacked: boolean,
): { min: number; max: number; integers: boolean } {
  let min = 0;
  let max = 0;
  let integers = true;
  for (const row of data) {
    const values = keys.map((key) => readNumber(row, key));
    if (values.some((value) => !Number.isInteger(value))) integers = false;
    if (stacked) {
      // Matches stackOffset="sign": positives pile up, negatives pile down.
      max = Math.max(max, values.reduce((sum, value) => sum + Math.max(0, value), 0));
      min = Math.min(min, values.reduce((sum, value) => sum + Math.min(0, value), 0));
    } else {
      max = Math.max(max, ...values);
      min = Math.min(min, ...values);
    }
  }
  return { min, max, integers };
}

/* Advance widths of Inter in em, bucketed. Close enough (±5%) to size an axis
   gutter or truncate a label without measuring the DOM, and the same on every
   render whether or not the webfont has arrived yet. */
const NARROW_GLYPHS = " !',.:;Iijl|";
const SLIM_GLYPHS = "()/[]\\1frt";
const MEDIUM_GLYPHS = '"*-?^_`{}–';
const WIDE_GLYPHS = "%@MWmw";

function glyphWidth(glyph: string): number {
  if (NARROW_GLYPHS.includes(glyph)) return 0.28;
  if (SLIM_GLYPHS.includes(glyph)) return 0.39;
  if (MEDIUM_GLYPHS.includes(glyph)) return 0.48;
  if (WIDE_GLYPHS.includes(glyph)) return 0.93;
  if (glyph >= "A" && glyph <= "Z") return 0.7;
  if (glyph >= "a" && glyph <= "z") return 0.58;
  return 0.63;
}

/** Approximate rendered width of UI text in px. */
export function estimateTextWidth(text: string, fontSize: number = CHART_FONT_SIZE): number {
  let em = 0;
  for (const glyph of text) em += glyphWidth(glyph);
  return em * fontSize;
}

/** Shortens text with an ellipsis so it fits `maxWidth` px. */
export function truncateText(text: string, maxWidth: number, fontSize: number = CHART_FONT_SIZE): string {
  if (estimateTextWidth(text, fontSize) <= maxWidth) return text;
  let kept = text;
  while (kept.length > 1 && estimateTextWidth(`${kept}…`, fontSize) > maxWidth) kept = kept.slice(0, -1);
  return `${kept.trimEnd()}…`;
}

/** Width to reserve for left-hand axis labels so the widest one never clips. */
export function axisGutter(labels: readonly string[], maxWidth = 96): number {
  const widest = labels.reduce((width, label) => Math.max(width, estimateTextWidth(label)), 0);
  return Math.min(maxWidth, Math.ceil(widest) + VALUE_AXIS_TICK_MARGIN + 2);
}

/* ── Frame ─────────────────────────────────────────────────────────────── */

/** How long after a frame mounts an off-screen chart may draw anyway (in idle time). */
const OFFSCREEN_DELAY_MS = 2000;

const idleQueue: Array<() => void> = [];
let idlePumping = false;

/** The next idle moment (a short timeout where requestIdleCallback is missing, as in Safari). */
function onIdle(run: () => void): void {
  if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(run, { timeout: 3000 });
  else window.setTimeout(run, 120);
}

function pumpIdleQueue(): void {
  onIdle(() => {
    idleQueue.shift()?.();
    if (idleQueue.length > 0) pumpIdleQueue();
    else idlePumping = false;
  });
}

/** Runs `mount` in an idle moment — one queued mount per moment, so off-screen charts never draw in a single long task. Returns a cancel. */
function mountWhenIdle(mount: () => void): () => void {
  idleQueue.push(mount);
  if (!idlePumping) {
    idlePumping = true;
    pumpIdleQueue();
  }
  return () => {
    const index = idleQueue.indexOf(mount);
    if (index >= 0) idleQueue.splice(index, 1);
  };
}

type ChartAnimation = "auto" | false;

const ChartAnimationContext = createContext<ChartAnimation>(false);

/**
 * `isAnimationActive` for a series inside a `ChartFrame`: on while the frame
 * makes its entrance, off afterwards.
 */
export function useChartAnimation(): ChartAnimation {
  return useContext(ChartAnimationContext);
}

export interface ChartFrameProps {
  /** Fixed height in px (default 260). The width always follows the parent. */
  height?: number;
  className?: string;
  children: React.ReactNode;
}

/**
 * Responsive container for a recharts chart. Gives the chart a fixed height and
 * a width that follows its card (safe inside flex and grid, and inside hidden
 * parents), keeps edge labels and hover dots from being clipped, and lets
 * series animate once — on entrance — instead of on every re-render or resize.
 *
 * @example
 * <ChartFrame height={220}>
 *   <AreaChart data={rows}>…</AreaChart>
 * </ChartFrame>
 */
export function ChartFrame({ height = 260, className, children }: ChartFrameProps): React.ReactElement {
  const frame = useRef<HTMLDivElement>(null);
  const [hasSize, setHasSize] = useState(false);
  const [near, setNear] = useState(false);
  const [settled, setSettled] = useState(false);
  const shown = hasSize && near;

  // recharts warns, and draws nothing, when it measures an empty box — which is
  // what a frame inside a hidden parent is (`hidden md:block`, a kept-mounted
  // tab). So the chart is only mounted while the frame has a real size. The
  // observer reports right after layout, so nothing forces an extra one.
  useEffect(() => {
    const element = frame.current;
    if (!element) return undefined;
    const observer = new ResizeObserver(([entry]) => {
      const box = entry?.contentRect;
      setHasSize(box !== undefined && box.width > 0 && box.height > 0);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // A recharts chart is the most expensive thing on a page to draw, so it mounts
  // once its frame comes near the screen (and then stays): the page paints its
  // text first and stays responsive while it loads. Charts further down still
  // draw once the page has settled, one per idle moment — so print and long
  // screenshots have them all.
  useEffect(() => {
    const element = frame.current;
    if (!element || near) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { rootMargin: "240px 0px" },
    );
    observer.observe(element);
    let dequeue: (() => void) | undefined;
    const delay = window.setTimeout(() => {
      dequeue = mountWhenIdle(() => setNear(true));
    }, OFFSCREEN_DELAY_MS);
    return () => {
      observer.disconnect();
      window.clearTimeout(delay);
      dequeue?.();
    };
  }, [near]);

  // Series animate once: the window opens when the chart first shows and closes
  // for good after the entrance, so later data changes and resizes redraw instantly.
  useEffect(() => {
    if (!shown || settled) return undefined;
    const timer = window.setTimeout(() => setSettled(true), ENTRANCE_WINDOW_MS);
    return () => window.clearTimeout(timer);
  }, [shown, settled]);

  return (
    <div
      // `isolate` keeps the tooltip's z-index inside the frame, under sticky page chrome.
      className={cn(
        "relative isolate w-full min-w-0 text-[11px] [&_.recharts-surface:focus-visible]:outline-2 [&_.recharts-surface:focus-visible]:outline-offset-4 [&_.recharts-surface]:overflow-visible [&_.recharts-surface]:rounded-sm",
        className,
      )}
      data-slot="chart-frame"
      ref={frame}
      style={{ height }}
    >
      <ChartAnimationContext value={settled ? false : "auto"}>
        {shown && (
          <ResponsiveContainer height="100%" minWidth={0} width="100%">
            {children}
          </ResponsiveContainer>
        )}
      </ChartAnimationContext>
    </div>
  );
}

/**
 * Quiet placeholder with the same footprint as a chart, for series with nothing to plot.
 *
 * @example
 * <ChartEmpty height={220} label="No revenue recorded yet" />
 */
export function ChartEmpty({
  height = 260,
  label = "No data for this period",
  className,
}: {
  height?: number;
  label?: string;
  className?: string;
}): React.ReactElement {
  return (
    <div
      className={cn(
        "flex w-full min-w-0 items-center justify-center rounded-xl border border-dashed px-4 text-center text-muted-foreground text-sm",
        className,
      )}
      data-slot="chart-empty"
      style={{ height }}
    >
      {label}
    </div>
  );
}

/* ── Tooltip ───────────────────────────────────────────────────────────── */

export interface ChartTooltipItem {
  label: React.ReactNode;
  /** Already formatted. */
  value: React.ReactNode;
  /** Swatch colour (any CSS colour). Omit for a row without a swatch. */
  color?: string;
}

export interface ChartTooltipCardProps {
  /** Heading row — usually the hovered category ("Jul", "Week of Dec 1"). */
  label?: React.ReactNode;
  items: readonly ChartTooltipItem[];
  /** Summary row under a hairline, e.g. a stack total. */
  footer?: { label: React.ReactNode; value: React.ReactNode };
  className?: string;
}

/**
 * The tooltip surface every chart shares: a popover card with a heading and one
 * row per series (swatch, label, right-aligned value).
 *
 * @example
 * <ChartTooltipCard
 *   label="July"
 *   items={[{ label: "Revenue", value: "$148,200", color: "var(--chart-1)" }]}
 * />
 */
export function ChartTooltipCard({ label, items, footer, className }: ChartTooltipCardProps): React.ReactElement {
  return (
    <div
      className={cn(
        "pointer-events-none relative grid min-w-36 gap-1.5 whitespace-nowrap rounded-lg border bg-popover not-dark:bg-clip-padding px-3 py-2 text-popover-foreground text-xs shadow-lg/5 before:pointer-events-none before:absolute before:inset-0 before:rounded-[calc(var(--radius-lg)-1px)] before:shadow-[0_1px_--theme(--color-black/4%)] dark:before:shadow-[0_-1px_--theme(--color-white/6%)]",
        className,
      )}
      data-slot="chart-tooltip"
    >
      {label != null && label !== "" && <div className="font-medium">{label}</div>}
      <div className="grid gap-1">
        {items.map((item, index) => (
          // Rows are positional (one per series) and never reorder.
          <div className="flex items-center gap-2" key={index}>
            {item.color && (
              <span
                aria-hidden
                className="size-2 shrink-0 rounded-[3px]"
                style={{ backgroundColor: item.color }}
              />
            )}
            <span className="text-muted-foreground">{item.label}</span>
            <span className="nums ml-auto pl-4 font-medium">{item.value}</span>
          </div>
        ))}
      </div>
      {footer && (
        <div className="flex items-center gap-2 border-t pt-1.5">
          <span className="text-muted-foreground">{footer.label}</span>
          <span className="nums ml-auto pl-4 font-medium">{footer.value}</span>
        </div>
      )}
    </div>
  );
}

export interface ChartSeriesTooltipProps
  extends Partial<Pick<TooltipContentProps, "active" | "label" | "payload">> {
  series: readonly ResolvedSeries[];
  format: (value: number) => string;
  /** Adds a "Total" row (stacked charts). */
  total?: boolean;
  /** Lists the last series first so rows mirror a vertical stack. */
  reverse?: boolean;
}

/**
 * Adapter between the recharts tooltip payload and `ChartTooltipCard`. Pass it
 * as an element — recharts clones it with `active`, `label` and `payload`.
 *
 * @example
 * <Tooltip content={<ChartSeriesTooltip format={money} series={resolved} />} />
 */
export function ChartSeriesTooltip({
  active,
  label,
  payload,
  series,
  format,
  total = false,
  reverse = false,
}: ChartSeriesTooltipProps): React.ReactElement | null {
  if (!active || !payload || payload.length === 0) return null;

  const rows = payload.flatMap((entry) => {
    const value = typeof entry.value === "number" ? entry.value : Number.NaN;
    if (entry.type === "none" || !Number.isFinite(value)) return [];
    const match = series.find((item) => item.key === entry.dataKey);
    return [
      {
        color: match?.color ?? entry.color,
        label: match?.label ?? String(entry.name ?? ""),
        value,
      },
    ];
  });
  if (rows.length === 0) return null;
  if (reverse) rows.reverse();

  return (
    <ChartTooltipCard
      footer={
        total && rows.length > 1
          ? { label: "Total", value: format(rows.reduce((sum, row) => sum + row.value, 0)) }
          : undefined
      }
      items={rows.map((row) => ({ color: row.color, label: row.label, value: format(row.value) }))}
      label={label}
    />
  );
}


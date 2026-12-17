import { useMemo } from "react";
import { Area, AreaChart, CartesianGrid, ReferenceLine, Tooltip, XAxis, YAxis } from "recharts";
import {
  axisGutter,
  ChartEmpty,
  ChartFrame,
  ChartSeriesTooltip,
  GRID_PROPS,
  LINE_CURSOR,
  niceTicks,
  SERIES_ANIMATION,
  tickBudget,
  TOOLTIP_PROPS,
  useChartAnimation,
  useChartId,
  useResolvedSeries,
  valueExtent,
  X_AXIS_PROPS,
  Y_AXIS_PROPS,
  ZERO_LINE,
} from "@/components/charts/chart-frame";
import type { ChartSeries, ResolvedSeries } from "@/components/charts/chart-frame";
import { compact, number } from "@/lib/format";

export interface AreaTrendProps<T extends object> {
  /** Rows in display order (oldest first). */
  data: readonly T[];
  /** Row property holding the ready-to-print x label ("Jul", "Dec 3"). */
  xKey: keyof T & string;
  /** One line per series; colours default to the chart palette in order. A series with `variant: "line"` gets no fill. */
  series: readonly ChartSeries[];
  /** Height in px (default 260). */
  height?: number;
  /** Formats tooltip values — and axis ticks, unless `axisFormat` is given. */
  format?: (value: number) => string;
  /** Shorter format for axis ticks, e.g. `moneyCompact` next to `format={money}`. */
  axisFormat?: (value: number) => string;
  /** "area" adds a soft gradient fill under each line (default); "line" draws lines only. */
  variant?: "area" | "line";
  /** Stack the series on top of each other instead of overlaying them. */
  stacked?: boolean;
  showYAxis?: boolean;
  showGrid?: boolean;
  className?: string;
}

/** Gradient fill opacity, top → bottom. */
const FILL_PRIMARY = [0.24, 0] as const;
const FILL_SECONDARY = [0.1, 0] as const;
const FILL_STACKED = [0.34, 0.14] as const;

const MARGIN_WITH_AXIS = { bottom: 0, left: 0, right: 14, top: 8 } as const;
// Without an axis gutter the first x label needs room to hang left of the plot.
const MARGIN_BARE = { bottom: 0, left: 14, right: 14, top: 8 } as const;

/**
 * Trend over time: smooth thin lines, a soft gradient fill, hairline grid and a
 * shared tooltip. Sizes itself to its card; give it a height.
 *
 * @example
 * <AreaTrend
 *   data={analytics.monthly}
 *   xKey="label"
 *   series={[
 *     { key: "revenue", label: "Revenue" },
 *     { key: "expenses", label: "Expenses" },
 *   ]}
 *   format={money}
 *   axisFormat={moneyCompact}
 * />
 */
export function AreaTrend<T extends object>(props: AreaTrendProps<T>): React.ReactElement {
  const { data, height = 260, className } = props;
  if (data.length === 0 || props.series.length === 0) {
    return <ChartEmpty className={className} height={height} />;
  }
  return (
    <ChartFrame className={className} height={height}>
      <AreaTrendPlot {...props} height={height} />
    </ChartFrame>
  );
}

function AreaTrendPlot<T extends object>({
  data,
  xKey,
  series,
  height,
  format,
  axisFormat,
  variant = "area",
  stacked = false,
  showYAxis = true,
  showGrid = true,
}: AreaTrendProps<T> & { height: number }): React.ReactElement {
  const animation = useChartAnimation();
  const gradientId = useChartId("area");
  const resolved = useResolvedSeries(series);

  const scale = useMemo(() => {
    const extent = valueExtent(
      data,
      resolved.map((item) => item.key),
      stacked,
    );
    const ticks = niceTicks(extent.min, extent.max, {
      integers: extent.integers,
      maxTicks: tickBudget(height - X_AXIS_PROPS.height),
    });
    return { domain: [ticks[0], ticks[ticks.length - 1]] as const, ticks };
  }, [data, resolved, stacked, height]);

  const valueFormat = format ?? number;
  const tickFormat = axisFormat ?? format ?? compact;
  const gutter = axisGutter(scale.ticks.map(tickFormat));
  // Widened on purpose: recharts cannot resolve its typed data keys against a generic row type.
  const categoryKey: string = xKey;
  // A series can ask to stay a plain line over the others' fills.
  const filled = (item: ResolvedSeries): boolean => variant === "area" && item.variant !== "line";

  return (
    <AreaChart
      data={data}
      margin={showYAxis ? MARGIN_WITH_AXIS : MARGIN_BARE}
      stackOffset={stacked ? "sign" : "none"}
    >
      {resolved.some(filled) && (
        <defs>
          {resolved.map((item, index) => {
            if (!filled(item)) return null;
            // Stacked bands are parts of a whole, so each keeps a visible tint. Overlaid
            // areas fade to nothing, and only the first one gets a full-strength wash.
            const [from, to] = stacked ? FILL_STACKED : index === 0 ? FILL_PRIMARY : FILL_SECONDARY;
            return (
              <linearGradient id={`${gradientId}-${index}`} key={item.key} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={item.color} stopOpacity={from} />
                <stop offset="100%" stopColor={item.color} stopOpacity={to} />
              </linearGradient>
            );
          })}
        </defs>
      )}
      {showGrid && <CartesianGrid {...GRID_PROPS} vertical={false} />}
      {scale.ticks[0] < 0 && <ReferenceLine {...ZERO_LINE} y={0} />}
      <XAxis {...X_AXIS_PROPS} dataKey={categoryKey} />
      <YAxis
        {...Y_AXIS_PROPS}
        domain={scale.domain}
        hide={!showYAxis}
        tickFormatter={tickFormat}
        ticks={scale.ticks}
        width={gutter}
      />
      <Tooltip
        {...TOOLTIP_PROPS}
        content={<ChartSeriesTooltip format={valueFormat} reverse={stacked} series={resolved} total={stacked} />}
        cursor={LINE_CURSOR}
      />
      {resolved.map((item, index) => (
        <Area
          {...SERIES_ANIMATION}
          activeDot={{ fill: item.color, r: 3.5, stroke: "var(--card)", strokeWidth: 2 }}
          dataKey={item.key}
          // A single row has no line to draw, so mark the value with a dot instead.
          dot={data.length === 1 ? { fill: item.color, r: 3, strokeWidth: 0 } : false}
          fill={filled(item) ? `url(#${gradientId}-${index})` : "none"}
          fillOpacity={1}
          isAnimationActive={animation}
          key={item.key}
          name={item.label}
          stackId={stacked ? "stack" : undefined}
          stroke={item.color}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.75}
          type="monotone"
        />
      ))}
    </AreaChart>
  );
}

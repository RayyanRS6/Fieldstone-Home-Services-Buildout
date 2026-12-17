import { useMemo } from "react";
import { Bar, BarChart, BarStack, CartesianGrid, ReferenceLine, Tooltip, XAxis, YAxis } from "recharts";
import type { YAxisTickContentProps } from "recharts";
import {
  axisGutter,
  BAND_CURSOR,
  CHART_FONT_SIZE,
  ChartEmpty,
  ChartFrame,
  ChartSeriesTooltip,
  estimateTextWidth,
  GRID_PROPS,
  niceTicks,
  SERIES_ANIMATION,
  tickBudget,
  TOOLTIP_PROPS,
  truncateText,
  useChartAnimation,
  useResolvedSeries,
  valueExtent,
  X_AXIS_PROPS,
  Y_AXIS_PROPS,
  ZERO_LINE,
} from "@/components/charts/chart-frame";
import type { ChartSeries } from "@/components/charts/chart-frame";
import { compact, number } from "@/lib/format";

export interface BarSeriesProps<T extends object> {
  /** Rows in display order. */
  data: readonly T[];
  /** Row property holding the ready-to-print category label ("Week 48", a technician's name). */
  xKey: keyof T & string;
  /** One bar (or stack segment) per series; colours default to the chart palette in order. */
  series: readonly ChartSeries[];
  /** Height in px. Default 260; horizontal charts default to a comfortable row height per category. */
  height?: number;
  /** Formats tooltip values — and axis ticks, unless `axisFormat` is given. */
  format?: (value: number) => string;
  /** Shorter format for axis ticks, e.g. `moneyCompact` next to `format={money}`. */
  axisFormat?: (value: number) => string;
  /** Stack the series into one bar per category (rounded as a whole). */
  stacked?: boolean;
  /** Lay categories down the left side with bars running left to right. */
  horizontal?: boolean;
  /** Bar thickness in px. By default bars size themselves to the available space. */
  barSize?: number;
  /** Show the value axis (the numeric scale). Category labels are always shown. */
  showYAxis?: boolean;
  showGrid?: boolean;
  className?: string;
}

type CornerRadii = [number, number, number, number];

const ROUND_TOP: CornerRadii = [4, 4, 0, 0];
const ROUND_END: CornerRadii = [0, 4, 4, 0];

// A little room on the right for a last category label wider than its bar.
const VERTICAL_MARGIN = { bottom: 0, left: 0, right: 8, top: 8 } as const;
// The last value tick is centred on the plot edge, so it needs room to hang right.
const HORIZONTAL_MARGIN = { bottom: 0, left: 0, right: 18, top: 2 } as const;

/** Widest category label (px) before it is truncated in a horizontal chart. */
const MAX_CATEGORY_LABEL = 124;
const CATEGORY_ROW_HEIGHT = 34;

/**
 * Bars per category — grouped, stacked or horizontal — in the same grid, axis
 * and tooltip language as `AreaTrend`.
 *
 * @example
 * <BarSeries data={weeks} xKey="label" series={[{ key: "leads", label: "Leads" }]} />
 *
 * @example
 * // Stacked revenue by industry module, in the module colours
 * <BarSeries
 *   stacked
 *   data={monthly}
 *   xKey="label"
 *   series={modules.map((m) => ({ key: m.id, label: m.name, color: m.tone.color }))}
 *   format={money}
 *   axisFormat={moneyCompact}
 * />
 *
 * @example
 * <BarSeries horizontal data={technicians} xKey="name" series={[{ key: "jobs", label: "Jobs completed" }]} />
 */
export function BarSeries<T extends object>(props: BarSeriesProps<T>): React.ReactElement {
  const { data, horizontal = false, showYAxis = true, className } = props;
  const height =
    props.height ??
    (horizontal
      ? Math.max(120, data.length * CATEGORY_ROW_HEIGHT + (showYAxis ? X_AXIS_PROPS.height : 0) + 4)
      : 260);
  if (data.length === 0 || props.series.length === 0) {
    return <ChartEmpty className={className} height={height} />;
  }
  return (
    <ChartFrame className={className} height={height}>
      <BarSeriesPlot {...props} height={height} />
    </ChartFrame>
  );
}

function BarSeriesPlot<T extends object>({
  data,
  xKey,
  series,
  height,
  format,
  axisFormat,
  stacked = false,
  horizontal = false,
  barSize,
  showYAxis = true,
  showGrid = true,
}: BarSeriesProps<T> & { height: number }): React.ReactElement {
  const animation = useChartAnimation();
  const resolved = useResolvedSeries(series);

  const scale = useMemo(() => {
    const extent = valueExtent(
      data,
      resolved.map((item) => item.key),
      stacked,
    );
    const ticks = niceTicks(extent.min, extent.max, {
      integers: extent.integers,
      // A horizontal value axis shares one row of labels, so it gets fewer of them.
      maxTicks: horizontal ? 4 : tickBudget(height - X_AXIS_PROPS.height),
    });
    return { domain: [ticks[0], ticks[ticks.length - 1]] as const, ticks };
  }, [data, resolved, stacked, horizontal, height]);

  const categoryWidth = useMemo(() => {
    if (!horizontal) return 0;
    const widest = data.reduce(
      (width, row) => Math.max(width, estimateTextWidth(String((row as Record<string, unknown>)[xKey] ?? ""))),
      0,
    );
    return Math.min(MAX_CATEGORY_LABEL, Math.ceil(widest));
  }, [data, xKey, horizontal]);

  // Memoised: the tick renderer is part of the axis settings recharts tracks.
  const categoryTick = useMemo(
    () =>
      function CategoryTick({ x, y, payload }: YAxisTickContentProps): React.ReactElement {
        const full = String(payload.value ?? "");
        const shown = truncateText(full, categoryWidth);
        return (
          <text
            dy="0.355em"
            fill="var(--muted-foreground)"
            fontSize={CHART_FONT_SIZE}
            textAnchor="end"
            x={x}
            y={y}
          >
            {shown !== full && <title>{full}</title>}
            {shown}
          </text>
        );
      },
    [categoryWidth],
  );

  const valueFormat = format ?? number;
  const tickFormat = axisFormat ?? format ?? compact;
  // Widened on purpose: recharts cannot resolve its typed data keys against a generic row type.
  const categoryKey: string = xKey;

  const tooltip = (
    <Tooltip
      {...TOOLTIP_PROPS}
      content={
        <ChartSeriesTooltip
          format={valueFormat}
          reverse={stacked && !horizontal}
          series={resolved}
          total={stacked}
        />
      }
      cursor={BAND_CURSOR}
    />
  );

  const bars = resolved.map((item) => (
    <Bar
      {...SERIES_ANIMATION}
      barSize={barSize}
      dataKey={item.key}
      fill={item.color}
      isAnimationActive={animation}
      key={item.key}
      maxBarSize={horizontal ? 20 : 44}
      name={item.label}
      radius={stacked ? undefined : horizontal ? ROUND_END : ROUND_TOP}
    />
  ));
  // BarStack rounds the outer corners of the whole stack, whichever segment ends up on top.
  const body = stacked ? <BarStack radius={horizontal ? ROUND_END : ROUND_TOP}>{bars}</BarStack> : bars;

  if (horizontal) {
    return (
      <BarChart
        barCategoryGap="28%"
        barGap={2}
        data={data}
        layout="vertical"
        margin={HORIZONTAL_MARGIN}
        stackOffset={stacked ? "sign" : "none"}
      >
        {showGrid && <CartesianGrid {...GRID_PROPS} horizontal={false} />}
        {scale.ticks[0] < 0 && <ReferenceLine {...ZERO_LINE} x={0} />}
        <XAxis
          {...X_AXIS_PROPS}
          domain={scale.domain}
          hide={!showYAxis}
          interval="equidistantPreserveStart"
          tickFormatter={tickFormat}
          ticks={scale.ticks}
          type="number"
        />
        <YAxis
          {...Y_AXIS_PROPS}
          dataKey={categoryKey}
          tick={categoryTick}
          type="category"
          width={categoryWidth + Y_AXIS_PROPS.tickMargin + 2}
        />
        {tooltip}
        {body}
      </BarChart>
    );
  }

  return (
    <BarChart
      barCategoryGap="26%"
      barGap={2}
      data={data}
      margin={VERTICAL_MARGIN}
      stackOffset={stacked ? "sign" : "none"}
    >
      {showGrid && <CartesianGrid {...GRID_PROPS} vertical={false} />}
      {scale.ticks[0] < 0 && <ReferenceLine {...ZERO_LINE} y={0} />}
      <XAxis {...X_AXIS_PROPS} dataKey={categoryKey} />
      <YAxis
        {...Y_AXIS_PROPS}
        domain={scale.domain}
        hide={!showYAxis}
        tickFormatter={tickFormat}
        ticks={scale.ticks}
        width={axisGutter(scale.ticks.map(tickFormat))}
      />
      {tooltip}
      {body}
    </BarChart>
  );
}

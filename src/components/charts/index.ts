/**
 * Chart kit — the only place in the app that imports recharts.
 *
 *   recharts   AreaTrend · BarSeries · Donut  (+ ChartFrame for a custom chart)
 *   pure SVG   Sparkline · ProgressRing
 *   pure CSS   BarList · Funnel · HeatStrip · ChartLegend (+ CHART_COLORS / chartColor in ./legend)
 *
 * Importing anything from this index loads the recharts chunk (~480 KB). A screen
 * that draws no recharts chart imports its pieces from their own files instead:
 * "@/components/charts/bar-list", "…/heat-strip", "…/funnel", "…/progress-ring",
 * "…/sparkline", "…/legend".
 *
 * Colours come from `var(--chart-1…5)` (see CHART_COLORS) or a module tone's `color`.
 */
export { AreaTrend } from "@/components/charts/area-trend";
export type { AreaTrendProps } from "@/components/charts/area-trend";
export { BarList } from "@/components/charts/bar-list";
export type { BarListItem, BarListProps } from "@/components/charts/bar-list";
export { BarSeries } from "@/components/charts/bar-series";
export type { BarSeriesProps } from "@/components/charts/bar-series";
export {
  CHART_COLORS,
  chartColor,
  ChartEmpty,
  ChartFrame,
  ChartLegend,
  ChartTooltipCard,
} from "@/components/charts/chart-frame";
export type {
  ChartFrameProps,
  ChartLegendItem,
  ChartSeries,
  ChartTooltipCardProps,
  ChartTooltipItem,
} from "@/components/charts/chart-frame";
export { Donut } from "@/components/charts/donut";
export type { DonutDatum, DonutProps } from "@/components/charts/donut";
export { Funnel } from "@/components/charts/funnel";
export type { FunnelProps, FunnelStep } from "@/components/charts/funnel";
export { HeatStrip } from "@/components/charts/heat-strip";
export type { HeatStripCell, HeatStripProps } from "@/components/charts/heat-strip";
export { ProgressRing } from "@/components/charts/progress-ring";
export type { ProgressRingProps } from "@/components/charts/progress-ring";
export { Sparkline } from "@/components/charts/sparkline";
export type { SparklineProps } from "@/components/charts/sparkline";

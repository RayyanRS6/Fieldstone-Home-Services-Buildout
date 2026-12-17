import type { ReactElement } from "react";
import { BarSeries, ChartEmpty, ChartLegend } from "@/components/charts";
import { SectionCard } from "@/components/shared/section-card";
import { MARGIN_HEALTH, type MarginHealth } from "@/features/finance/labels";
import type { MarginBandRow } from "@/features/finance/model/job-financials";
import { number, plural } from "@/lib/format";

const HEALTH_ORDER: readonly MarginHealth[] = ["low", "watch", "healthy"];

const SERIES = HEALTH_ORDER.map((health) => ({
  key: health,
  label: MARGIN_HEALTH[health].label,
  color: MARGIN_HEALTH[health].color,
}));

const LEGEND = [
  { label: "Low < 25%", color: MARGIN_HEALTH.low.color },
  { label: "Watch 25–40%", color: MARGIN_HEALTH.watch.color },
  { label: "Healthy 40%+", color: MARGIN_HEALTH.healthy.color },
];

const CHART_HEIGHT = 184;

const jobs = (value: number): string => plural(value, "job");

export interface MarginDistributionCardProps {
  bands: readonly MarginBandRow[];
  finished: number;
  periodLabel: string;
  className?: string;
}

/** How the period's finished jobs spread across margin bands, each band in its health tone. */
export function MarginDistributionCard({
  bands,
  finished,
  periodLabel,
  className,
}: MarginDistributionCardProps): ReactElement {
  return (
    <SectionCard
      action={<ChartLegend className="max-md:hidden" items={LEGEND} />}
      className={className}
      contentClassName="flex flex-col gap-3"
      description={`${plural(finished, "finished job")} · ${periodLabel}`}
      title="Margin distribution"
    >
      {finished > 0 ? (
        <BarSeries
          axisFormat={number}
          data={bands}
          format={jobs}
          height={CHART_HEIGHT}
          series={SERIES}
          stacked
          xKey="label"
        />
      ) : (
        <ChartEmpty height={CHART_HEIGHT} label="Finished jobs are banded by margin here" />
      )}
      <ChartLegend className="md:hidden" items={LEGEND} />
    </SectionCard>
  );
}

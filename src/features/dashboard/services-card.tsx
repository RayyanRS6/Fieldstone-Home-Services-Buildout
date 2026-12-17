import { ChartPieIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Donut } from "@/components/charts";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { money, moneyCompact } from "@/lib/format";
import type { ServiceMix, ServiceMixWindow } from "./service-mix";
import { type DashboardMetrics, useServiceMix } from "./use-dashboard-metrics";

const WINDOW_LABEL: Record<Exclude<ServiceMixWindow, "period">, string> = {
  year: "Last 12 months",
  all: "All completed jobs",
};

function describe(mix: ServiceMix, periodLabel: string): string {
  const split = mix.dimension === "trade" ? "By trade" : mix.dimension === "jobType" ? (mix.serviceName ?? "By job type") : "By service";
  // With nothing to split there is no window to name either.
  if (mix.slices.length === 0) return split;
  return `${split} · ${mix.window === "period" ? periodLabel : WINDOW_LABEL[mix.window]}`;
}

export function ServicesCard({ metrics, className }: { metrics: DashboardMetrics; className?: string }): ReactElement {
  const mix = useServiceMix(metrics);
  const [only] = mix.slices;

  return (
    <SectionCard
      className={className}
      contentClassName="flex flex-col justify-center"
      description={describe(mix, metrics.range.label)}
      footer={
        mix.window !== "period" && mix.slices.length > 0
          ? `Too little finished in this period to split, so this covers ${WINDOW_LABEL[mix.window].toLowerCase()}.`
          : undefined
      }
      title="Revenue by service"
    >
      {mix.slices.length >= 2 ? (
        <Donut
          centerLabel="Revenue"
          data={mix.slices}
          format={moneyCompact}
          height={168}
          legend="bottom"
        />
      ) : only ? (
        <div className="flex flex-col items-center gap-1 py-6 text-center">
          <span className="nums font-semibold text-2xl tracking-tight">{money(only.value)}</span>
          <span className="text-muted-foreground text-sm">All from {only.label}</span>
        </div>
      ) : (
        <EmptyState
          compact
          description="Completed jobs split by what you sell once the first one is done."
          icon={ChartPieIcon}
          title="No completed jobs yet"
        />
      )}
    </SectionCard>
  );
}

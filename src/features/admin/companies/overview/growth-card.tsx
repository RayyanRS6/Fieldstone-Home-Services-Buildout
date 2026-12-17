import { type ReactElement, useMemo, useState } from "react";
import { AreaTrend, BarSeries, ChartLegend, chartColor } from "@/components/charts";
import { Delta } from "@/components/shared/delta";
import { SectionCard } from "@/components/shared/section-card";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { change, money, moneyCompact, number, plural } from "@/lib/format";
import { useCompanies } from "@/store";
import { growthSeries } from "../metrics";

type View = "mrr" | "companies";

const VIEWS: { value: View; label: string; title: string }[] = [
  { value: "mrr", label: "MRR", title: "MRR growth" },
  { value: "companies", label: "Companies", title: "Companies" },
];

const MRR_COLOR = chartColor(0);
const NEW_COLOR = chartColor(1);
const CHURN_COLOR = chartColor(2);

const MRR_SERIES = [{ key: "mrr", label: "MRR", color: MRR_COLOR }] as const;
const COMPANY_SERIES = [
  { key: "newCompanies", label: "New", color: NEW_COLOR },
  { key: "churned", label: "Churned", color: CHURN_COLOR },
] as const;

const CHART_HEIGHT = 252;

/** Twelve months of platform growth: recurring revenue, or companies joining and leaving. */
export function GrowthCard({ className }: { className?: string }): ReactElement {
  const companies = useCompanies();
  const [view, setView] = useState<View>("mrr");
  const rows = useMemo(() => growthSeries(companies), [companies]);

  const first = rows[0];
  const last = rows[rows.length - 1];
  const joined = rows.reduce((total, row) => total + row.newCompanies, 0);
  const churned = rows.reduce((total, row) => total + row.churned, 0);
  const current = VIEWS.find((option) => option.value === view) ?? VIEWS[0];

  return (
    <SectionCard
      action={
        <SegmentedControl aria-label="Chart" role="group" size="sm">
          {VIEWS.map((option) => (
            <SegmentedControlItem
              aria-pressed={option.value === view}
              data-pressed={option.value === view ? "" : undefined}
              key={option.value}
              onClick={() => setView(option.value)}
            >
              {option.label}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
      }
      className={className}
      contentClassName="flex flex-col gap-5"
      description={first && last ? `${first.label} – ${last.label} · by month` : "Last 12 months"}
      title={current.title}
    >
      {view === "mrr" ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
            <ChartLegend items={[{ label: "MRR now", color: MRR_COLOR, value: money(last?.mrr ?? 0) }]} />
            {first && last && first.mrr > 0 && (
              <span className="flex items-center gap-1.5 text-muted-foreground text-xs">
                <Delta value={change(last.mrr, first.mrr)} />
                since {first.label}
              </span>
            )}
          </div>
          <AreaTrend
            axisFormat={moneyCompact}
            data={rows}
            format={money}
            height={CHART_HEIGHT}
            series={MRR_SERIES}
            xKey="label"
          />
          <p className="-mt-1 text-muted-foreground text-xs">
            Plan price plus industry add-ons; trials count at the price they convert at, suspended accounts at zero.
          </p>
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
            <ChartLegend
              items={[
                { label: "New", color: NEW_COLOR, value: number(joined) },
                { label: "Churned", color: CHURN_COLOR, value: number(churned) },
              ]}
            />
            <span className="nums text-muted-foreground text-xs">
              {plural(last?.companies ?? 0, "company", "companies")} today
            </span>
          </div>
          <BarSeries data={rows} format={number} height={CHART_HEIGHT} series={COMPANY_SERIES} xKey="label" />
          <p className="-mt-1 text-muted-foreground text-xs">
            {first ? `Up from ${plural(first.companies, "company", "companies")} in ${first.label}` : "Accounts opened and closed each month"}
            {` · ${plural(joined, "account")} opened, ${number(churned)} closed`}
          </p>
        </>
      )}
    </SectionCard>
  );
}

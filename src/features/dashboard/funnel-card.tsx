import { FilterIcon } from "lucide-react";
import type { ReactElement } from "react";
import { paths } from "@/app/paths";
import { Funnel, type FunnelStep } from "@/components/charts";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { number, percent } from "@/lib/format";
import { CardLink } from "./card-parts";
import { ratio } from "./period";
import type { DashboardMetrics } from "./use-dashboard-metrics";

/**
 * A funnel narrows by definition, but a period's counts need not: estimates
 * built in the price calculator go out without a site visit. Each step is
 * capped at the one before it and the overflow is named in the step's hint,
 * so the rates stay at or under 100% and the totals still add up to the KPIs.
 */
function funnelSteps(counts: [label: string, value: number, overflow: string][]): FunnelStep[] {
  let cap = Number.POSITIVE_INFINITY;
  return counts.map(([label, value, overflow]) => {
    const shown = Math.min(value, cap);
    cap = shown;
    return value > shown ? { label, value: shown, hint: `+${number(value - shown)} ${overflow}` } : { label, value };
  });
}

export function FunnelCard({ metrics, className }: { metrics: DashboardMetrics; className?: string }): ReactElement {
  const { current, range } = metrics;
  // Pro-rated history can leave fractions; a funnel step is a whole number of people.
  const leads = Math.round(current.leads);
  const visits = Math.round(current.siteVisits);
  const sent = Math.round(current.estimatesSent);
  const won = Math.round(current.estimatesAccepted);
  const steps = funnelSteps([
    ["Leads", leads, ""],
    ["Site visits", visits, "for earlier leads"],
    ["Estimates sent", sent, "without a visit"],
    ["Won", won, "from earlier estimates"],
  ]);

  return (
    <SectionCard
      action={<CardLink to={paths.app.reports}>Reports</CardLink>}
      className={className}
      description={range.label}
      footer={
        leads > 0 ? (
          <span className="nums">
            {/* From the rounded counts, like the Lead → won KPI. */}
            <span className="font-medium text-foreground">{percent(ratio(won, leads), 1)}</span>{" "}
            of new leads became won jobs
          </span>
        ) : undefined
      }
      title="Sales funnel"
    >
      {leads > 0 ? (
        <Funnel format={number} steps={steps} />
      ) : (
        <EmptyState
          compact
          description="Leads, visits, estimates and wins for the period line up here."
          icon={FilterIcon}
          title="No leads in this period"
        />
      )}
    </SectionCard>
  );
}

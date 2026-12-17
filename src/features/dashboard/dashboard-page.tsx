import { PlusIcon } from "lucide-react";
import { type ReactElement, useState } from "react";
import { DateRangeSelect } from "@/components/shared/date-fields";
import type { DateRangePreset } from "@/components/shared/date-range";
import { Page, PageHeader } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { NewLeadSheet } from "@/features/leads/new-lead-sheet";
import { firstName, fullDate } from "@/lib/format";
import { useCurrentCompany, useCurrentUser } from "@/store";
import { ActivityCard } from "./activity-card";
import { AttentionCard } from "./attention-card";
import { FunnelCard } from "./funnel-card";
import { KpiStrip, SecondaryStats } from "./kpi-section";
import { PipelineCard } from "./pipeline-card";
import { RevenueCard } from "./revenue-card";
import { ServicesCard } from "./services-card";
import { TeamCard } from "./team-card";
import { TodayCard } from "./today-card";
import { useDashboardMetrics } from "./use-dashboard-metrics";

function greeting(hour: number): string {
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  return "Good evening";
}

/*
 * One grid, four shapes, chosen by the grid's own width — the sidebar can be
 * open, an icon rail or gone, so the viewport says little about the room the
 * cards get. The source order is the phone order (the KPIs, then what needs
 * doing today); two columns from 40rem; from 58rem (a laptop with the sidebar
 * open) a 12-column grid in a 7 │ 5 rhythm:
 *
 *   KPI strip ·························································· 12
 *   secondary stats ···················································· 12
 *   revenue & expenses ························ 7 │ sales funnel ··········· 5
 *   today ····································· 7 │ needs attention ········ 5
 *   team ······································ 7 │ pipeline ··············· 5
 *   recent activity ··························· 7 │ services ··············· 5
 *
 * and from 66rem three across:
 *
 *   revenue & expenses ·························· 8 │ sales funnel ········· 4
 *   today ···························· 5 │ needs attention ········ 4 │ pipeline ··· 3
 *   team ····························· 5 │ recent activity ········ 4 │ services ··· 3
 *
 * Columns keep a theme: people and the day on the left, feeds in the middle,
 * where the money sits on the right. `[--i:n]` staggers the entrance in
 * reading order for each layout.
 */
const PLACE = {
  kpis: "animate-enter [--i:1] @[40rem]/dash:col-span-2 @[58rem]/dash:col-span-12 @[58rem]/dash:row-start-1",
  today:
    "animate-enter [--i:2] @[58rem]/dash:col-span-7 @[58rem]/dash:col-start-1 @[58rem]/dash:row-start-4 @[58rem]/dash:[--i:5] @[66rem]/dash:col-span-5",
  attention:
    "animate-enter [--i:3] @[58rem]/dash:col-span-5 @[58rem]/dash:col-start-8 @[58rem]/dash:row-start-4 @[58rem]/dash:[--i:6] @[66rem]/dash:col-span-4 @[66rem]/dash:col-start-6",
  secondary:
    "animate-enter [--i:4] @[40rem]/dash:col-span-2 @[58rem]/dash:col-span-12 @[58rem]/dash:row-start-2 @[58rem]/dash:[--i:2]",
  revenue:
    "animate-enter [--i:5] @[40rem]/dash:col-span-2 @[58rem]/dash:col-span-7 @[58rem]/dash:col-start-1 @[58rem]/dash:row-start-3 @[58rem]/dash:[--i:3] @[66rem]/dash:col-span-8",
  funnel:
    "animate-enter [--i:6] @[58rem]/dash:col-span-5 @[58rem]/dash:col-start-8 @[58rem]/dash:row-start-3 @[58rem]/dash:[--i:4] @[66rem]/dash:col-span-4 @[66rem]/dash:col-start-9",
  pipeline:
    "animate-enter [--i:7] @[58rem]/dash:col-span-5 @[58rem]/dash:col-start-8 @[58rem]/dash:row-start-5 @[66rem]/dash:col-span-3 @[66rem]/dash:col-start-10 @[66rem]/dash:row-start-4",
  services:
    "animate-enter [--i:8] @[58rem]/dash:col-span-5 @[58rem]/dash:col-start-8 @[58rem]/dash:row-start-6 @[66rem]/dash:col-span-3 @[66rem]/dash:col-start-10 @[66rem]/dash:row-start-5",
  activity:
    "animate-enter [--i:8] @[58rem]/dash:col-span-7 @[58rem]/dash:col-start-1 @[58rem]/dash:row-start-6 @[66rem]/dash:col-span-4 @[66rem]/dash:col-start-6 @[66rem]/dash:row-start-5",
  team: "animate-enter [--i:8] @[40rem]/dash:col-span-2 @[58rem]/dash:col-span-7 @[58rem]/dash:col-start-1 @[58rem]/dash:row-start-5 @[58rem]/dash:[--i:7] @[66rem]/dash:col-span-5 @[66rem]/dash:[--i:8]",
} as const;

export default function DashboardPage(): ReactElement {
  const company = useCurrentCompany();
  const user = useCurrentUser();
  const [period, setPeriod] = useState<DateRangePreset>("30d");
  const [newLeadOpen, setNewLeadOpen] = useState(false);
  const metrics = useDashboardMetrics(period);
  const today = metrics.range.end;

  return (
    <>
      {/* The grid staggers its own cards, so the page's entrance only runs on the header. */}
      <Page className="*:nth-2:animate-none">
        <PageHeader
          actions={
            <>
              <DateRangeSelect onChange={setPeriod} value={period} />
              <Button data-testid="dashboard-new-lead" onClick={() => setNewLeadOpen(true)}>
                <PlusIcon aria-hidden="true" />
                New lead
              </Button>
            </>
          }
          description={
            <>
              {/* A no-break space keeps the dash at the end of a line, never at the start of the next. */}
              Here’s how {company.name} is doing{" "}— <span className="whitespace-nowrap">{fullDate(today)}</span>
            </>
          }
          title={`${greeting(new Date().getHours())}, ${firstName(user.name)}`}
        />
        <div className="@container/dash min-w-0">
          <div
            className="grid min-w-0 grid-cols-1 gap-4 @[40rem]/dash:grid-cols-2 @[58rem]/dash:grid-cols-12"
            data-testid="dashboard-grid"
          >
            <KpiStrip className={PLACE.kpis} metrics={metrics} />
            <TodayCard className={PLACE.today} />
            <AttentionCard className={PLACE.attention} />
            <SecondaryStats className={PLACE.secondary} metrics={metrics} />
            <RevenueCard className={PLACE.revenue} months={metrics.months} />
            <FunnelCard className={PLACE.funnel} metrics={metrics} />
            <PipelineCard className={PLACE.pipeline} onNewLead={() => setNewLeadOpen(true)} />
            <ServicesCard className={PLACE.services} metrics={metrics} />
            <ActivityCard className={PLACE.activity} />
            <TeamCard className={PLACE.team} />
          </div>
        </div>
      </Page>
      <NewLeadSheet onOpenChange={setNewLeadOpen} open={newLeadOpen} />
    </>
  );
}

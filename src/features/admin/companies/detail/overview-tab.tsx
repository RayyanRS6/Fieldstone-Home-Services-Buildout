import { endOfWeek, startOfWeek, subDays } from "date-fns";
import {
  AtSignIcon,
  CalculatorIcon,
  CalendarDaysIcon,
  ClockIcon,
  GlobeIcon,
  InboxIcon,
  LinkIcon,
  type LucideIcon,
  PhoneIcon,
  UserIcon,
  ZapIcon,
} from "lucide-react";
import { type ReactElement, useMemo } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { AreaTrend, ChartEmpty, chartColor } from "@/components/charts";
import { ActivityFeed } from "@/components/shared/activity-feed";
import { resolveDateRange } from "@/components/shared/date-range";
import { DetailItem, DetailList } from "@/components/shared/detail-list";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { StatStrip } from "@/components/shared/stat-card";
import { useNow } from "@/components/shell/sync-clock";
import { buildPeriodSource, isCovered, monthlyTotals, totalsBetween } from "@/features/dashboard/period";
import { US_TIME_ZONES } from "@/features/settings/company/time-zones";
import { change, money, moneyCompact, number, plural } from "@/lib/format";
import { useWorkspaceFor } from "@/store";
import type { Company, JobStatus, WorkspaceData } from "@/types";

const ACTIVE_JOBS: readonly JobStatus[] = ["scheduled", "in_progress", "on_hold"];
const REVENUE = chartColor(0);

/** "Central time" — the zone's US name, as the workspace's company profile names it (not its IANA city). */
function zoneName(timezone: string): string {
  const zone = US_TIME_ZONES.find((option) => option.value === timezone);
  return zone ? zone.label.replace(/ \(.+\)$/, "") : timezone;
}

function useCompanyStats(ws: WorkspaceData, now: number) {
  return useMemo(() => {
    const at = new Date(now);
    const range = resolveDateRange("30d", at);
    const source = buildPeriodSource(ws, at);
    const current = totalsBetween(source, range.start, range.end);
    const previous = totalsBetween(source, range.previousStart, range.previousEnd);
    const comparable = isCovered(source, range.previousStart);
    const months = monthlyTotals(source)
      .slice(0, -1)
      .map((month) => ({ label: month.label, revenue: Math.round(month.revenue) }));
    const weekStart = startOfWeek(at, { weekStartsOn: 1 }).getTime();
    const weekEnd = endOfWeek(at, { weekStartsOn: 1 }).getTime();
    const since = subDays(at, 30).getTime();
    return {
      current,
      previous,
      comparable,
      months,
      activeJobs: ws.jobs.filter((job) => ACTIVE_JOBS.includes(job.status)).length,
      calculatorLeads: ws.leads.filter((lead) => lead.source === "calculator" && Date.parse(lead.createdAt) >= since).length,
      appointmentsThisWeek: ws.appointments.filter((a) => {
        const start = Date.parse(a.start);
        return start >= weekStart && start <= weekEnd && a.status !== "cancelled";
      }).length,
      automationsOn: ws.automations.filter((a) => a.enabled).length,
      calculators: Object.values(ws.calculators),
    };
  }, [ws, now]);
}

/** That company's own numbers, its account details and what its team did lately. */
export function OverviewTab({ company }: { company: Company }): ReactElement {
  const ws = useWorkspaceFor(company.id);
  if (!ws) {
    return (
      <EmptyState
        description="This company's workspace hasn't been created yet."
        icon={UserIcon}
        title="No workspace yet"
      />
    );
  }
  return <Overview company={company} ws={ws} />;
}

function Overview({ company, ws }: { company: Company; ws: WorkspaceData }): ReactElement {
  const now = useNow(60_000);
  const stats = useCompanyStats(ws, now);
  const members = useMemo(() => new Map(ws.team.map((m) => [m.id, m])), [ws.team]);
  const published = stats.calculators.filter((c) => c.published).length;
  const revenueTotal = stats.months.reduce((sum, m) => sum + m.revenue, 0);
  const technicians = ws.team.filter((member) => member.role === "technician").length;
  const freeSeats = company.seatLimit - company.seatsUsed;

  // Workspace links point into /app of whichever company is open, so the admin view lists without them.
  const activity = ws.activity.slice(0, 7).map((item) => {
    const actor = members.get(item.actorId ?? "");
    return { id: item.id, at: item.at, kind: item.kind, text: item.text, actor };
  });

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-12">
      <StatStrip
        className="xl:col-span-12"
        items={[
          {
            label: "Leads, last 30 days",
            value: number(Math.round(stats.current.leads)),
            delta: stats.comparable && stats.previous.leads > 0 ? change(stats.current.leads, stats.previous.leads) : undefined,
            deltaLabel: stats.comparable && stats.previous.leads > 0 ? "vs previous 30 days" : undefined,
            hint:
              stats.calculatorLeads > 0
                ? `${number(stats.calculatorLeads)} from the price calculator`
                : "None from the price calculator yet",
          },
          {
            label: "Active jobs",
            value: number(stats.activeJobs),
            hint:
              stats.appointmentsThisWeek > 0
                ? `${plural(stats.appointmentsThisWeek, "visit")} booked this week`
                : "No visits booked this week",
          },
          {
            label: "Revenue, last 30 days",
            value: money(stats.current.revenue),
            delta:
              stats.comparable && stats.previous.revenue > 0 ? change(stats.current.revenue, stats.previous.revenue) : undefined,
            deltaLabel: stats.comparable && stats.previous.revenue > 0 ? "vs previous 30 days" : undefined,
            hint:
              stats.current.jobsCompleted > 0
                ? `${plural(Math.round(stats.current.jobsCompleted), "job")} completed`
                : "No jobs completed yet",
          },
          {
            label: "Team members",
            value: number(ws.team.length),
            hint: `${technicians > 0 ? plural(technicians, "technician") : "No technicians yet"} · ${
              freeSeats > 0 ? `${plural(freeSeats, "seat")} free` : freeSeats === 0 ? "every seat taken" : "over the seat limit"
            }`,
          },
        ]}
      />

      <SectionCard
        className="xl:col-span-8"
        contentClassName="flex flex-col gap-4"
        description={
          stats.months.length > 0
            ? `${stats.months[0].label} – ${stats.months[stats.months.length - 1].label} · finished months`
            : "By month"
        }
        title="Revenue"
      >
        {revenueTotal > 0 ? (
          <>
            <p className="nums text-muted-foreground text-xs">
              <span className="font-medium text-foreground">{money(revenueTotal)}</span> over {plural(stats.months.length, "month")}
            </p>
            <AreaTrend
              axisFormat={moneyCompact}
              data={stats.months}
              format={money}
              height={220}
              series={[{ key: "revenue", label: "Revenue", color: REVENUE }]}
              xKey="label"
            />
          </>
        ) : (
          <ChartEmpty height={248} label="Revenue shows here once their first job is completed" />
        )}
      </SectionCard>

      <SectionCard className="xl:col-span-4" title="Account">
        <DetailList className="[&_[data-slot=detail-item]]:grid-cols-[minmax(0,5.75rem)_minmax(0,1fr)]">
          <DetailItem icon={UserIcon} label="Owner">
            {company.ownerName}
          </DetailItem>
          <DetailItem icon={AtSignIcon} label="Email">
            <span className="[overflow-wrap:anywhere]">{company.ownerEmail}</span>
          </DetailItem>
          <DetailItem icon={PhoneIcon} label="Phone">
            {company.phone || <span className="text-muted-foreground">Not added</span>}
          </DetailItem>
          <DetailItem icon={GlobeIcon} label="Website">
            {company.website ? (
              <span className="break-all">{company.website.replace(/^https?:\/\//, "")}</span>
            ) : (
              <span className="text-muted-foreground">Not added</span>
            )}
          </DetailItem>
          <DetailItem icon={ClockIcon} label="Timezone">
            {zoneName(company.timezone)}
          </DetailItem>
          <DetailItem icon={LinkIcon} label="Estimator">
            <Link
              className="font-mono text-xs underline-offset-4 [overflow-wrap:anywhere] hover:underline"
              to={paths.estimate(company.slug)}
            >
              /estimate/{company.slug}
            </Link>
          </DetailItem>
        </DetailList>
      </SectionCard>

      <SectionCard
        className="xl:col-span-4"
        contentClassName="flex flex-col gap-3"
        description="How the team uses the product"
        // The switches keep their state through a suspension; only their effect is paused.
        footer={
          company.status === "suspended"
            ? "Automations and online estimates are paused while the workspace is suspended."
            : undefined
        }
        title="Usage"
      >
        <UsageRow
          icon={CalculatorIcon}
          label="Price calculator"
          value={
            stats.calculators.length === 0
              ? "No calculator"
              : published > 0
                ? `${published} of ${stats.calculators.length} published`
                : "Not published yet"
          }
        />
        <UsageRow icon={InboxIcon} label="Calculator leads, 30 days" value={number(stats.calculatorLeads)} />
        <UsageRow icon={CalendarDaysIcon} label="Visits this week" value={number(stats.appointmentsThisWeek)} />
        <UsageRow
          icon={ZapIcon}
          label="Automations on"
          value={`${number(stats.automationsOn)} of ${number(ws.automations.length)}`}
        />
      </SectionCard>

      <SectionCard
        className="xl:col-span-8"
        description="Latest from their workspace"
        title="Workspace activity"
      >
        {activity.length > 0 ? (
          <ActivityFeed dense items={activity} />
        ) : (
          <EmptyState compact description="Leads, visits and jobs show up here as the team works." title="Nothing yet" />
        )}
      </SectionCard>
    </div>
  );
}

function UsageRow({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
}): ReactElement {
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        <Icon aria-hidden="true" className="size-3.5" />
      </span>
      <span className="min-w-0 flex-1 truncate text-muted-foreground">{label}</span>
      <span className="nums shrink-0 font-medium">{value}</span>
    </div>
  );
}

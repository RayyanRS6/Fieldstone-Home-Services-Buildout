import { FilterIcon, SparklesIcon } from "lucide-react";
import { type ReactElement, useState } from "react";
import { AreaTrend, BarSeries, ChartEmpty, ChartLegend, chartColor, Funnel } from "@/components/charts";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { StatStrip, type StatCardProps } from "@/components/shared/stat-card";
import { type PeriodTotals, ratio } from "@/features/dashboard/period";
import { change, money, moneyCompact, number, percent, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Insight } from "../metrics/insights";
import type { MonthlyPicture } from "../metrics/overview";
import { enter, Footnote, LegendRow, TAB_GRID, TrendBadge, ViewSwitch } from "../parts";
import { reportTabHref } from "../report-tabs";
import { type ReportScope, whole } from "../scope";
import { useOverviewReport } from "../use-reports";

const DAY = 86_400_000;
/** Taller than the other charts: the card sits beside the five highlights. */
const TREND_HEIGHT = 300;

/** Relative change for amounts and counts; nothing without a baseline. */
function growth(current: number, previous: number | undefined): number | undefined {
  return previous !== undefined && previous > 0 ? change(current, previous) : undefined;
}

type Rate = (totals: PeriodTotals) => [part: number, whole: number];

/*
 * Pro-rated history leaves fractions in the counts, but the tiles print whole
 * ones — so a rate of counts is taken from the counts as printed (rounded
 * first), and a rate whose printed base is 0 reads "—", as on the Dashboard.
 * Money stays exact.
 */
const wonRate: Rate = (t) => [whole(t.estimatesAccepted), whole(t.leads)];
const marginRate: Rate = (t) => [t.revenue - t.costs, t.revenue];

/** Point difference between two periods' rates; nothing when either has no base. */
function shift(current: PeriodTotals, previous: PeriodTotals | undefined, rate: Rate): number | undefined {
  if (!previous) return undefined;
  const [part, base] = rate(previous);
  const [currentPart, currentBase] = rate(current);
  return base > 0 && currentBase > 0 ? currentPart / currentBase - part / base : undefined;
}

function rateText(totals: PeriodTotals, rate: Rate, digits = 0): string {
  const [part, base] = rate(totals);
  return base > 0 ? percent(part / base, digits) : "—";
}

/** A sparkline only says something with more than one point and not all zero. */
function trendOf(trend: readonly PeriodTotals[], pick: (totals: PeriodTotals) => number): number[] | undefined {
  const values = trend.map(pick);
  return values.length > 1 && values.some((value) => value > 0) ? values : undefined;
}

function kpis(scope: ReportScope): StatCardProps[] {
  const { current: c, previous: p, trend, range, now } = scope;
  const days = Math.max(1, (Math.min(range.end.getTime(), now) - range.start.getTime()) / DAY);
  // A one-day period has no daily rate to speak of.
  const oneDay = range.end.getTime() - range.start.getTime() <= DAY;
  // The counts as printed: every rate in a hint is taken from these.
  const leads = whole(c.leads);
  const visits = whole(c.siteVisits);
  const sent = whole(c.estimatesSent);
  const won = whole(c.estimatesAccepted);
  const jobs = whole(c.jobsCompleted);
  return [
    {
      label: "Leads",
      value: number(leads),
      delta: growth(c.leads, p?.leads),
      hint: leads <= 0 ? "No new leads yet" : oneDay ? "So far today" : `${number(c.leads / days)} a day`,
      trend: trendOf(trend, (t) => t.leads),
      href: reportTabHref("sales"),
    },
    {
      label: "Lead → won rate",
      value: rateText(c, wonRate, 1),
      delta: shift(c, p, wonRate),
      hint: leads > 0 ? `${number(won)} won of ${plural(leads, "lead")}` : "Wins show once leads come in",
      trend: trendOf(trend, (t) => ratio(...wonRate(t))),
      href: reportTabHref("sales"),
    },
    {
      label: "Site visits completed",
      value: number(visits),
      delta: growth(c.siteVisits, p?.siteVisits),
      hint: leads > 0 ? `${percent(ratio(visits, leads))} of new leads` : "No visits yet",
      trend: trendOf(trend, (t) => t.siteVisits),
      href: reportTabHref("operations"),
    },
    {
      label: "Estimates sent",
      value: number(sent),
      delta: growth(c.estimatesSent, p?.estimatesSent),
      hint: leads > 0 ? `${percent(ratio(sent, leads))} of new leads` : "No estimates sent yet",
      trend: trendOf(trend, (t) => t.estimatesSent),
      href: reportTabHref("sales"),
    },
    {
      label: "Estimates accepted",
      value: number(won),
      delta: growth(c.estimatesAccepted, p?.estimatesAccepted),
      hint: sent > 0 ? `${percent(ratio(won, sent))} of those sent` : "None accepted yet",
      trend: trendOf(trend, (t) => t.estimatesAccepted),
      href: reportTabHref("sales"),
    },
    {
      label: "Jobs completed",
      value: number(jobs),
      delta: growth(c.jobsCompleted, p?.jobsCompleted),
      hint: jobs > 0 ? `${money(c.revenue / jobs)} average job` : "No completed jobs yet",
      trend: trendOf(trend, (t) => t.jobsCompleted),
      href: reportTabHref("operations"),
    },
    {
      label: "Revenue",
      value: money(c.revenue),
      delta: growth(c.revenue, p?.revenue),
      hint: c.revenue <= 0 ? "No revenue yet" : oneDay ? "So far today" : `${money(c.revenue / days)} a day`,
      trend: trendOf(trend, (t) => t.revenue),
      href: reportTabHref("financial"),
    },
    {
      // Costs are every expense, overhead included, so this is the net margin (as Finance labels it).
      label: "Net margin",
      value: rateText(c, marginRate, 1),
      delta: shift(c, p, marginRate),
      hint:
        c.revenue <= 0
          ? "Margin shows with the first revenue"
          : scope.focus
            ? "Business-wide: costs aren’t split by industry"
            : `${money(c.revenue - c.costs)} net profit`,
      trend: trendOf(trend, (t) => ratio(...marginRate(t))),
      href: reportTabHref("financial"),
    },
  ];
}

export function OverviewTab({ scope }: { scope: ReportScope }): ReactElement {
  const { picture, funnel, insights } = useOverviewReport(scope);
  return (
    <div className={TAB_GRID}>
      <StatStrip className={cn(enter(0), "md:col-span-2 xl:col-span-12")} items={kpis(scope)} />
      <HighlightsCard
        className={cn(enter(1), "md:col-span-2 xl:col-span-4 xl:col-start-9 xl:row-start-2 xl:[--i:2]")}
        insights={insights}
        period={scope.range.label}
      />
      <TrendCard
        className={cn(enter(2), "md:col-span-2 xl:col-span-8 xl:col-start-1 xl:row-start-2 xl:[--i:1]")}
        picture={picture}
      />
      <SectionCard
        className={cn(enter(3), "md:col-span-2 xl:col-span-12")}
        description={`${scope.range.label} · from new lead to won job, with the rate at each step`}
        footer={
          whole(scope.current.leads) > 0 ? (
            // The same rate as the KPI above, from the same counts as printed.
            <span className="nums">
              <span className="font-medium text-foreground">{rateText(scope.current, wonRate, 1)}</span> of new leads
              became won jobs
            </span>
          ) : undefined
        }
        title="Sales funnel"
      >
        {whole(scope.current.leads) > 0 ? (
          <Funnel format={number} steps={funnel} />
        ) : (
          <EmptyState
            compact
            description="Leads, visits, estimates and wins for the period line up here."
            icon={FilterIcon}
            title="No leads in this period"
          />
        )}
      </SectionCard>
    </div>
  );
}

function HighlightsCard({
  insights,
  period,
  className,
}: {
  insights: Insight[];
  period: string;
  className?: string;
}): ReactElement {
  return (
    <SectionCard className={className} description={`What stands out · ${period.toLowerCase()}`} title="Highlights">
      {insights.length > 0 ? (
        <ul className="@container -my-1 grid gap-x-6 @2xl:grid-cols-2">
          {insights.map((insight) => (
            <li className="flex items-start gap-3 border-b py-3 last:border-b-0 @2xl:[&:nth-last-child(2):nth-child(odd)]:border-b-0" key={insight.id}>
              <TrendBadge tone={insight.tone} trend={insight.trend} />
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="text-pretty font-medium text-sm leading-5">{insight.text}</p>
                <p className="nums text-pretty text-muted-foreground text-xs leading-4">{insight.detail}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          compact
          description="Trends and standouts write themselves here once leads and jobs come in."
          icon={SparklesIcon}
          title="Nothing to call out yet"
        />
      )}
    </SectionCard>
  );
}

type TrendView = "revenue" | "volume";

const REVENUE = chartColor(0);
const LEADS = chartColor(0);
const JOBS = chartColor(1);
const REVENUE_SERIES = [{ key: "revenue", label: "Revenue", color: REVENUE }] as const;
const VOLUME_SERIES = [
  { key: "leads", label: "New leads", color: LEADS },
  { key: "jobs", label: "Jobs completed", color: JOBS },
] as const;

function TrendCard({ picture, className }: { picture: MonthlyPicture; className?: string }): ReactElement {
  const [view, setView] = useState<TrendView>("revenue");
  const { rows, running, totals, best } = picture;
  const span = rows.length > 0 ? `${rows[0].label} – ${rows[rows.length - 1].label}` : "Monthly";
  const months = Math.max(1, rows.length);

  return (
    <SectionCard
      action={
        <ViewSwitch
          label="Chart"
          onChange={setView}
          options={[
            { value: "revenue", label: "Revenue" },
            {
              value: "volume",
              label: (
                <>
                  <span>Leads</span>
                  <span className="hidden sm:inline">&amp; jobs</span>
                </>
              ),
            },
          ]}
          value={view}
        />
      }
      className={className}
      contentClassName="flex flex-col gap-5"
      description={`${span} · by month`}
      title={view === "revenue" ? "Revenue trend" : "Leads & jobs"}
    >
      {view === "revenue" ? (
        <>
          <LegendRow aside={running ? `${running.label} so far: ${money(running.revenue)}` : undefined}>
            <ChartLegend items={[{ label: "Revenue", color: REVENUE, value: money(totals.revenue) }]} />
          </LegendRow>
          {totals.revenue > 0 ? (
            <AreaTrend
              axisFormat={moneyCompact}
              data={rows}
              format={money}
              height={TREND_HEIGHT}
              series={REVENUE_SERIES}
              xKey="label"
            />
          ) : (
            <ChartEmpty height={TREND_HEIGHT} label="Revenue shows here once the first job is completed" />
          )}
          <Footnote>
            {totals.revenue > 0 && best
              ? `Best month: ${best.label} at ${money(best.revenue)} · ${money(totals.revenue / months)} a month on average`
              : "Completed jobs add up here month by month"}
          </Footnote>
        </>
      ) : (
        <>
          <LegendRow
            aside={running ? `${running.label} so far: ${number(running.leads)} leads · ${number(running.jobs)} jobs` : undefined}
          >
            <ChartLegend
              items={[
                { label: "New leads", color: LEADS, value: number(totals.leads) },
                { label: "Jobs completed", color: JOBS, value: number(totals.jobs) },
              ]}
            />
          </LegendRow>
          {totals.leads + totals.jobs > 0 ? (
            <BarSeries data={rows} format={number} height={TREND_HEIGHT} series={VOLUME_SERIES} xKey="label" />
          ) : (
            <ChartEmpty height={TREND_HEIGHT} label="Leads and completed jobs show here month by month" />
          )}
          <Footnote>
            {totals.leads > 0
              ? `Averaging ${number(totals.leads / months)} new leads and ${number(totals.jobs / months)} completed jobs a month`
              : "New leads from every source are counted here"}
          </Footnote>
        </>
      )}
    </SectionCard>
  );
}

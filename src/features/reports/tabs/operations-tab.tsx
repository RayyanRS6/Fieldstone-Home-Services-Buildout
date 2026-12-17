import { CalendarDaysIcon, TimerIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import {
  AreaTrend,
  BarList,
  BarSeries,
  ChartEmpty,
  ChartLegend,
  chartColor,
  HeatStrip,
  ProgressRing,
} from "@/components/charts";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { ratio } from "@/features/dashboard/period";
import { number, percent, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { SplitDimension } from "../metrics/financial";
import {
  type AppointmentWeek,
  type BusyGrid,
  durationText,
  type Reliability,
  type VolumeMonth,
} from "../metrics/operations";
import { CHART_HEIGHT, enter, Footnote, LegendRow, TAB_GRID, ViewSwitch } from "../parts";
import type { ReportScope } from "../scope";
import { useOperationsReport } from "../use-reports";

type WeekView = "type" | "status";

const TYPE_SERIES = [
  { key: "site_visit", label: "Site visits", color: chartColor(0) },
  { key: "job", label: "Job days", color: chartColor(1) },
  { key: "maintenance", label: "Maintenance", color: chartColor(3) },
  { key: "follow_up", label: "Follow-ups", color: chartColor(2) },
] as const;

const STATUS_SERIES = [
  { key: "completed", label: "Completed", color: chartColor(1) },
  { key: "booked", label: "Booked", color: chartColor(2) },
  { key: "no_show", label: "No-show", color: chartColor(0) },
  { key: "cancelled", label: "Cancelled", color: chartColor(4) },
] as const;

const VISITS = chartColor(0);
const JOBS = chartColor(1);

const DURATION_BY: Record<SplitDimension, string> = {
  industry: "by industry",
  service: "by service",
  jobType: "by job type",
};

export function OperationsTab({ scope }: { scope: ReportScope }): ReactElement {
  const { weeks, reliability, volume, durations, durationDimension, busy } = useOperationsReport(scope);
  const slowest = durations.find((row) => row.key !== "other");

  return (
    <div className={TAB_GRID}>
      <AppointmentsCard className={cn(enter(0), "md:col-span-2 xl:col-span-8")} weeks={weeks} />
      <ReliabilityCard className={cn(enter(1), "xl:col-span-4")} data={reliability} />
      <VisitsCard className={cn(enter(2), "xl:col-span-6")} months={volume} />
      <JobsCard className={cn(enter(3), "xl:col-span-6")} months={volume} />
      <SectionCard
        className={cn(enter(4), "xl:col-span-6")}
        description={
          slowest && durations.length > 1
            ? `${slowest.label} runs longest: ${durationText(slowest.hours)} from start to finish`
            : `Scheduled start to completion, ${DURATION_BY[durationDimension]}`
        }
        footer={
          durations.length > 0
            ? `${plural(durations.reduce((sum, row) => sum + row.jobs, 0), "completed job")} on record`
            : undefined
        }
        title="Average job duration"
      >
        {durations.length > 0 ? (
          <BarList
            format={durationText}
            items={durations.map((row) => ({
              label: row.label,
              value: row.hours,
              color: row.color,
              hint: plural(row.jobs, "job"),
            }))}
          />
        ) : (
          <EmptyState
            compact
            description="How long work takes from its scheduled start to completion shows here."
            icon={TimerIcon}
            title="No completed jobs on record"
          />
        )}
      </SectionCard>
      <BusyCard className={cn(enter(5), "md:col-span-2 xl:col-span-6")} grid={busy} />
    </div>
  );
}

function AppointmentsCard({ weeks, className }: { weeks: AppointmentWeek[]; className?: string }): ReactElement {
  const [view, setView] = useState<WeekView>("type");
  const rows = useMemo(() => weeks.map((week) => (week.current ? { ...week, label: "This week" } : week)), [weeks]);
  const total = weeks.reduce((sum, week) => sum + week.total, 0);
  // A remodeler books no maintenance visits: kinds with nothing on the schedule stay out of the legend.
  const series = (view === "type" ? TYPE_SERIES : STATUS_SERIES)
    .map((entry) => ({ ...entry, total: weeks.reduce((sum, week) => sum + week[entry.key], 0) }))
    .filter((entry) => entry.total > 0 || total === 0);

  return (
    <SectionCard
      action={
        <ViewSwitch
          label="Group appointments"
          onChange={setView}
          options={[
            { value: "type", label: "Type" },
            { value: "status", label: "Status" },
          ]}
          value={view}
        />
      }
      className={className}
      contentClassName="flex flex-col gap-5"
      description={
        total > 0
          ? `${plural(total, "appointment")} on the schedule, week by week`
          : "Site visits, job days, maintenance and follow-ups, week by week"
      }
      title="Appointments"
    >
      <ChartLegend items={series.map((entry) => ({ label: entry.label, color: entry.color, value: number(entry.total) }))} />
      {total > 0 ? (
        <BarSeries data={rows} format={number} height={CHART_HEIGHT} series={series} stacked xKey="label" />
      ) : (
        <ChartEmpty height={CHART_HEIGHT} label="Booked appointments show here week by week" />
      )}
    </SectionCard>
  );
}

function ReliabilityCard({ data, className }: { data: Reliability; className?: string }): ReactElement {
  const rows = [
    {
      label: "No-shows",
      value: data.due > 0 ? percent(ratio(data.noShows, data.due), 1) : "—",
      note: data.due > 0 ? `${number(data.noShows)} of ${plural(data.due, "appointment")}` : "Nothing due yet",
    },
    {
      label: "Cancellations",
      value: data.due > 0 ? percent(ratio(data.cancelled, data.due), 1) : "—",
      note: data.due > 0 ? `${number(data.cancelled)} of ${plural(data.due, "appointment")}` : "Nothing due yet",
    },
    {
      label: "Jobs finished on schedule",
      value: data.finished > 0 ? percent(ratio(data.finishedOnSchedule, data.finished)) : "—",
      note: data.finished > 0 ? `${number(data.finishedOnSchedule)} of ${plural(data.finished, "completed job")}` : "No completed jobs yet",
    },
  ];

  return (
    <SectionCard
      className={className}
      contentClassName="flex flex-col gap-4"
      description="Arrivals, no-shows and finishing on time"
      title="On-time performance"
    >
      <div className="flex items-center gap-4">
        <ProgressRing
          color="var(--chart-4)"
          size={72}
          strokeWidth={6}
          value={data.onTimeArrival === undefined ? 0 : data.onTimeArrival * 100}
        >
          <span className="nums font-semibold text-sm">
            {data.onTimeArrival === undefined ? "—" : percent(data.onTimeArrival)}
          </span>
        </ProgressRing>
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="font-medium text-sm">On-time arrival</span>
          <span className="text-pretty text-muted-foreground text-xs">
            {data.onTimeArrival === undefined
              ? "Shows once technicians have visits behind them"
              : `Average across ${plural(data.technicians, "technician")}`}
          </span>
        </div>
      </div>
      <dl className="flex flex-col">
        {rows.map((row) => (
          <div className="flex items-baseline justify-between gap-3 border-t py-2.5 last:pb-0" key={row.label}>
            <dt className="flex min-w-0 flex-col">
              <span className="text-sm">{row.label}</span>
              <span className="nums text-muted-foreground text-xs">{row.note}</span>
            </dt>
            <dd className="nums shrink-0 font-semibold text-sm">{row.value}</dd>
          </div>
        ))}
      </dl>
    </SectionCard>
  );
}

function span(months: readonly VolumeMonth[]): string {
  return months.length > 0 ? `${months[0].label} – ${months[months.length - 1].label}` : "Monthly";
}

function VisitsCard({ months, className }: { months: VolumeMonth[]; className?: string }): ReactElement {
  const total = months.reduce((sum, month) => sum + month.visits, 0);
  const rate = months.length > 0 ? months.reduce((sum, month) => sum + month.visitRate, 0) / months.length : 0;
  return (
    <SectionCard
      className={className}
      contentClassName="flex flex-col gap-5"
      description={`${span(months)} · by month`}
      title="Site visits completed"
    >
      <LegendRow aside={total > 0 ? `${number(total / Math.max(1, months.length))} a month` : undefined}>
        <ChartLegend items={[{ label: "Site visits", color: VISITS, value: number(total) }]} />
      </LegendRow>
      {total > 0 ? (
        <AreaTrend data={months} format={number} height={CHART_HEIGHT} series={[{ key: "visits", label: "Site visits", color: VISITS }]} xKey="label" />
      ) : (
        <ChartEmpty height={CHART_HEIGHT} label="Completed site visits show here month by month" />
      )}
      <Footnote>
        {total > 0 ? `${percent(rate)} of new leads get a site visit` : "Visits completed in the field are counted here"}
      </Footnote>
    </SectionCard>
  );
}

function JobsCard({ months, className }: { months: VolumeMonth[]; className?: string }): ReactElement {
  const total = months.reduce((sum, month) => sum + month.jobs, 0);
  const busiest = months.reduce<VolumeMonth | undefined>((top, month) => (month.jobs > (top?.jobs ?? 0) ? month : top), undefined);
  return (
    <SectionCard
      className={className}
      contentClassName="flex flex-col gap-5"
      description={`${span(months)} · by month`}
      title="Jobs completed"
    >
      <LegendRow aside={total > 0 ? `${number(total / Math.max(1, months.length))} a month` : undefined}>
        <ChartLegend items={[{ label: "Jobs completed", color: JOBS, value: number(total) }]} />
      </LegendRow>
      {total > 0 ? (
        <BarSeries data={months} format={number} height={CHART_HEIGHT} series={[{ key: "jobs", label: "Jobs completed", color: JOBS }]} xKey="label" />
      ) : (
        <ChartEmpty height={CHART_HEIGHT} label="Completed jobs show here month by month" />
      )}
      <Footnote>
        {busiest ? `Busiest month: ${busiest.label} with ${plural(busiest.jobs, "job")}` : "Every completed job is counted here"}
      </Footnote>
    </SectionCard>
  );
}

function BusyCard({ grid, className }: { grid: BusyGrid; className?: string }): ReactElement {
  const max = Math.max(0, ...grid.rows.flatMap((row) => row.cells.map((cell) => cell.value)));
  return (
    <SectionCard
      className={className}
      description={
        grid.peak ? `Busiest: ${grid.peak.day}, ${grid.peak.block}` : "Appointments by weekday and time of day"
      }
      footer={
        grid.total > 0
          ? `${plural(grid.total, "appointment")} on the schedule${
              grid.cancelled > 0 ? `, not counting ${plural(grid.cancelled, "cancellation")}` : ""
            } · stronger color is busier`
          : undefined
      }
      title="Busiest days"
    >
      {grid.total > 0 ? (
        <div className="flex flex-col gap-1.5" role="group" aria-label="Appointments by weekday and time block">
          <div aria-hidden="true" className="flex items-end gap-3">
            <span className="w-9 shrink-0" />
            <div className="flex min-w-0 flex-1 gap-[3px]">
              {grid.blocks.map((block) => (
                <span className="min-w-0 flex-1 truncate text-center text-muted-foreground text-xs" key={block}>
                  {block}
                </span>
              ))}
            </div>
          </div>
          {grid.rows.map((row) => (
            <div className="flex items-center gap-3" key={row.day}>
              <span className="w-9 shrink-0 text-muted-foreground text-xs">{row.day}</span>
              <HeatStrip
                cells={row.cells}
                className="min-w-0 flex-1"
                format={(value) => plural(value, "appointment")}
                max={max}
              />
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          compact
          description="Once appointments are booked, the busiest weekdays and hours stand out here."
          icon={CalendarDaysIcon}
          title="Nothing on the schedule"
        />
      )}
    </SectionCard>
  );
}

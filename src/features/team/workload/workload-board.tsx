import { format } from "date-fns";
import type { CSSProperties, ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
// From their files: nothing on the team page draws a recharts chart, so it skips that chunk.
import { HeatStrip } from "@/components/charts/heat-strip";
import { ChartLegend } from "@/components/charts/legend";
import { PersonAvatar } from "@/components/shared/person";
import { SectionCard } from "@/components/shared/section-card";
import { ToneBadge, ToneDot } from "@/components/shared/status-badge";
import { longDate, time } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useLookups } from "@/store";
import { dayLine, hoursLabel, loadLabel } from "../lib/labels";
import { DAY_CAPACITY_MINUTES, type MemberSnapshot } from "../lib/selectors";
import { TYPE_LEGEND } from "./appointment-tones";
import { DayTimeline, isWithin, rangeHours, rangePosition, type TimelineRange } from "./day-timeline";

/** Person · today's timeline · the week. The header uses the same grid so the hour scale lines up. */
const ROW_GRID = "grid gap-x-6 gap-y-3 lg:grid-cols-[15rem_minmax(0,1fr)_9rem] lg:items-center";

const legend = TYPE_LEGEND.map(({ label, color }) => ({ label, color }));

export function WorkloadBoard({
  rows,
  range,
  now,
}: {
  rows: MemberSnapshot[];
  range: TimelineRange;
  now: number;
}): ReactElement {
  const lookups = useLookups();
  const customerName = (id: string): string | undefined => lookups.customer(id)?.name;
  const week = rows[0]?.week ?? [];

  return (
    <SectionCard
      action={<ChartLegend className="hidden md:flex" items={legend} />}
      description={`${longDate(new Date(now))} · ${time(new Date(range.start))} – ${time(new Date(range.end))}, busiest first`}
      flush
      title="Who is doing what"
    >
      <div className={cn(ROW_GRID, "border-b px-4 py-2.5 sm:px-5")}>
        <span className="hidden font-medium text-muted-foreground text-xs lg:block">Today</span>
        <HourScale now={now} range={range} />
        <span className="hidden lg:block">
          <span className="mb-1 block font-medium text-muted-foreground text-xs">Next 7 days</span>
          <WeekInitials week={week} />
        </span>
        {/* Below lg each row's week strip sits under its timeline, after a fixed-width label: the initials line up with it. */}
        <div className="flex items-center gap-3 lg:hidden">
          <span className="w-32 shrink-0" />
          <WeekInitials className="flex-1" week={week} />
        </div>
      </div>
      <ol className="divide-y">
        {rows.map((row, index) => (
          <WorkloadRow
            customerName={customerName}
            index={index}
            key={row.member.id}
            now={now}
            range={range}
            row={row}
          />
        ))}
      </ol>
      <ChartLegend className="border-t px-4 py-3 md:hidden" items={legend} />
    </SectionCard>
  );
}

/** One initial per day of the week strip, spaced like its cells. */
function WeekInitials({ week, className }: { week: MemberSnapshot["week"]; className?: string }): ReactElement {
  return (
    <span aria-hidden="true" className={cn("flex gap-[3px] text-[10px] text-muted-foreground leading-none", className)}>
      {week.map((day) => (
        <span className="flex-1 text-center" key={day.label}>
          {format(day.date, "EEEEE")}
        </span>
      ))}
    </span>
  );
}

/**
 * Hour labels centred on the timeline's hour lines, with the brand "now"
 * marker. The edges go unlabelled — the card's description gives the range.
 */
function HourScale({ range, now }: { range: TimelineRange; now: number }): ReactElement {
  const hours = rangeHours(range).slice(1, -1);
  const showNow = isWithin(range, now);
  return (
    <div aria-hidden="true" className="relative h-4 text-[11px] text-muted-foreground leading-4">
      {hours.map((at, index) => (
        <span
          className={cn(
            "nums absolute top-0 -translate-x-1/2 whitespace-nowrap",
            // Every other hour on narrow timelines; every hour from xl.
            index % 2 === 1 && "hidden xl:inline",
            showNow && Math.abs(rangePosition(range, at) - rangePosition(range, now)) < 9 && "invisible",
          )}
          key={at}
          style={{ left: `${rangePosition(range, at)}%` }}
        >
          {format(at, "h a")}
        </span>
      ))}
      {showNow && (
        <span
          className="nums absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap bg-card px-1 font-medium text-brand"
          style={{ left: `${rangePosition(range, now)}%` }}
        >
          {format(now, "h:mm")}
        </span>
      )}
    </div>
  );
}

function WorkloadRow({
  row,
  range,
  now,
  index,
  customerName,
}: {
  row: MemberSnapshot;
  range: TimelineRange;
  now: number;
  index: number;
  customerName: (id: string) => string | undefined;
}): ReactElement {
  const { member, today, upcoming, week, weekMinutes } = row;
  const line = dayLine(today, upcoming);
  const heavy = today.minutes > DAY_CAPACITY_MINUTES || week[0]?.overlap;

  return (
    <li
      className={cn(ROW_GRID, "px-4 py-3 sm:px-5", index < 8 && "animate-enter")}
      style={{ "--i": index } as CSSProperties}
    >
      <Link
        className="group -m-1.5 flex min-w-0 items-center gap-3 rounded-lg p-1.5 outline-none transition-colors duration-150 hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring"
        to={paths.app.member(member.id)}
      >
        <PersonAvatar hue={member.hue} initials={member.initials} name={member.name} status={member.status} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate font-medium text-sm leading-5">{member.name}</span>
            {heavy && (
              <ToneBadge className="shrink-0" size="sm" tone="warning">
                Overbooked
              </ToneBadge>
            )}
          </span>
          <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs leading-4">
            <ToneDot className="size-1.5" tone={line.tone} />
            <span className="truncate">
              <span className="nums">{line.lead}</span>
              {line.detail && <> · {line.detail}</>}
            </span>
          </span>
        </span>
        <span className="nums shrink-0 text-muted-foreground text-xs lg:hidden">
          {loadLabel(today.count, today.minutes)}
        </span>
      </Link>

      <DayTimeline
        customerName={customerName}
        label={`${member.name}’s stops today`}
        now={now}
        range={range}
        stops={today.stops}
      />

      <div className="flex min-w-0 items-center gap-3 lg:block">
        {/* A fixed width, so every row's strip starts at the same x and lines up with the header's initials. */}
        <span className="nums w-32 shrink-0 text-muted-foreground text-xs lg:hidden">
          Next 7 days · <span className="text-foreground">{hoursLabel(weekMinutes)}</span>
        </span>
        <HeatStrip
          cells={week.map((day) => ({ label: day.label, value: Math.round((day.minutes / 60) * 10) / 10 }))}
          className="min-w-0 flex-1 [&>span]:h-6"
          color="var(--chart-4)"
          format={(hours) => `${hours}h booked`}
          max={DAY_CAPACITY_MINUTES / 60}
        />
      </div>
    </li>
  );
}

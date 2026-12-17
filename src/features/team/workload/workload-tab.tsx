import { addHours, startOfDay } from "date-fns";
import { CalendarPlusIcon, CalendarRangeIcon, TriangleAlertIcon, UserRoundXIcon } from "lucide-react";
import { type ReactElement, useMemo } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { type StatCardProps, StatStrip } from "@/components/shared/stat-card";
import { Button } from "@/components/ui/button";
import { CardLink } from "@/features/dashboard/card-parts";
import { dateTime, dayLabel, duration, firstName, number, percent, plural } from "@/lib/format";
import { useWorkspaceSlice } from "@/store";
import { hoursLabel } from "../lib/labels";
import { DAY_CAPACITY_MINUTES, type MemberSnapshot, type WorkloadSummary } from "../lib/selectors";
import { useWorkload } from "../lib/use-team";
import type { TimelineRange } from "./day-timeline";
import { WorkloadBoard } from "./workload-board";

const HOUR = 3_600_000;

/** Business hours, stretched to whole hours around any stop booked outside them. */
function useTimelineRange(rows: MemberSnapshot[], now: number): TimelineRange {
  const settings = useWorkspaceSlice("settings");
  const { start: open, end: close } = settings.businessHours;
  return useMemo(() => {
    const day = startOfDay(now);
    let start = addHours(day, open).getTime();
    let end = addHours(day, close).getTime();
    for (const { today } of rows) {
      for (const stop of today.stops) {
        start = Math.min(start, Math.floor(Date.parse(stop.start) / HOUR) * HOUR);
        end = Math.max(end, Math.ceil(Date.parse(stop.end) / HOUR) * HOUR);
      }
    }
    return { start: Math.max(start, day.getTime()), end: Math.min(end, day.getTime() + 24 * HOUR) };
  }, [rows, now, open, close]);
}

export function WorkloadTab({
  roster,
  now,
}: {
  roster: ReadonlyMap<string, MemberSnapshot>;
  now: number;
}): ReactElement {
  const summary = useWorkload(roster, now);
  const range = useTimelineRange(summary.rows, now);

  if (summary.rows.length === 0) {
    return (
      <SectionCard>
        <EmptyState
          action={
            <Button render={<Link to={paths.app.appointmentNew()} />} size="sm" variant="outline">
              <CalendarPlusIcon aria-hidden="true" />
              Book a visit
            </Button>
          }
          description="Once technicians are on the team and visits are booked, each person’s day and week lines up here."
          icon={CalendarRangeIcon}
          title="No one on the schedule yet"
        />
      </SectionCard>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <StatStrip items={stats(summary)} />
      <Attention summary={summary} />
      <WorkloadBoard now={now} range={range} rows={summary.rows} />
    </div>
  );
}

function stats(summary: WorkloadSummary): StatCardProps[] {
  const { stopsToday, doneToday, openToday, techsOut, techs, free, bookedMinutes, capacityMinutes, unassigned, overbooked } =
    summary;
  const issues = unassigned.length + overbooked.length;
  return [
    {
      label: "Stops today",
      value: number(stopsToday),
      hint: stopsToday > 0 ? `${number(doneToday)} done · ${number(openToday)} to go` : "Nothing booked today",
    },
    {
      label: "Technicians out today",
      value: techs > 0 ? `${number(techsOut)} of ${number(techs)}` : "—",
      hint:
        free.length === 0
          ? techs > 0
            ? "Everyone has stops today"
            : "No technicians yet"
          : `Free: ${free.slice(0, 2).map((member) => firstName(member.name)).join(", ")}${free.length > 2 ? ` +${free.length - 2}` : ""}`,
    },
    {
      label: "Booked next 7 days",
      value: hoursLabel(bookedMinutes),
      hint:
        capacityMinutes > 0
          ? `${percent(bookedMinutes / capacityMinutes)} of weekday crew time`
          : "No technician hours to book",
    },
    {
      label: "Needs a look",
      value: number(issues),
      hint: issues === 0 ? "Every stop covered, no one double-booked" : attentionHint(summary),
    },
  ];
}

function attentionHint({ unassigned, overbooked }: WorkloadSummary): string {
  const parts = [
    unassigned.length > 0 ? `${plural(unassigned.length, "stop")} unassigned` : undefined,
    overbooked.length > 0 ? `${plural(overbooked.length, "overbooked day")}` : undefined,
  ].filter(Boolean);
  return parts.join(" · ");
}

/** Unassigned stops and overbooked days, each a link to where it gets fixed. */
function Attention({ summary }: { summary: WorkloadSummary }): ReactElement | null {
  const { unassigned, overbooked } = summary;
  if (unassigned.length + overbooked.length === 0) return null;
  const items = [
    ...unassigned.map((stop) => ({
      id: stop.id,
      icon: UserRoundXIcon,
      title: `${stop.title} has no one assigned`,
      detail: dateTime(stop.start),
      href: paths.app.appointment(stop.id),
    })),
    ...overbooked.map(({ member, day }) => ({
      id: `${member.id}-${day.label}`,
      icon: TriangleAlertIcon,
      title: day.overlap
        ? `${member.name} is booked in two places at once`
        : `${member.name} is booked ${duration(day.minutes)}`,
      detail: `${dayLabel(day.date)} · ${day.minutes > DAY_CAPACITY_MINUTES ? `${duration(day.minutes - DAY_CAPACITY_MINUTES)} over a full day` : plural(day.count, "stop")}`,
      href: paths.app.member(member.id),
    })),
  ];

  return (
    <SectionCard
      action={<CardLink to={paths.app.schedule}>Open schedule</CardLink>}
      description="Rebalance these on the schedule"
      flush
      title="Needs a look"
    >
      <ul className="divide-y">
        {items.slice(0, 6).map((item) => (
          <li key={item.id}>
            <Link
              className="flex min-h-14 items-center gap-3 px-4 py-2.5 outline-none transition-colors duration-150 hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-5"
              to={item.href}
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-warning/8 text-warning-foreground dark:bg-warning/16">
                <item.icon aria-hidden="true" className="size-4" />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="truncate font-medium text-sm leading-5">{item.title}</span>
                <span className="nums truncate text-muted-foreground text-xs leading-4">{item.detail}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {items.length > 6 && (
        <p className="border-t px-4 py-2.5 text-muted-foreground text-xs sm:px-5">
          and {plural(items.length - 6, "more")} on the schedule
        </p>
      )}
    </SectionCard>
  );
}

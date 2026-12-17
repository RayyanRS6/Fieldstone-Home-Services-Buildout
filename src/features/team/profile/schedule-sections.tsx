import { addDays, isSameDay, startOfDay } from "date-fns";
import { CalendarCheck2Icon, CalendarClockIcon } from "lucide-react";
import { type ReactElement, useMemo } from "react";
import { paths } from "@/app/paths";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { CardLink } from "@/features/dashboard/card-parts";
import { countsTowardDay } from "@/features/field/lib/appointments";
import { dayLabel, firstName, plural } from "@/lib/format";
import { useEnabledModules, useLookups } from "@/store";
import type { Appointment, TeamMember } from "@/types";
import { dayLine, loadLabel } from "../lib/labels";
import { appointmentMinutes, type MemberDay } from "../lib/selectors";
import { StopRow } from "./stop-row";

export function TodaySection({ member, day }: { member: TeamMember; day: MemberDay }): ReactElement {
  const lookups = useLookups();
  const showModule = useEnabledModules().length > 1;
  const line = dayLine(day);

  return (
    <SectionCard
      action={<CardLink to={paths.app.schedule}>Open schedule</CardLink>}
      description={
        day.count > 0 ? `${loadLabel(day.count, day.minutes)} · ${line.lead.toLowerCase()}` : "Nothing booked today"
      }
      flush={day.stops.length > 0}
      title="Today"
    >
      {day.stops.length > 0 ? (
        <ol className="divide-y">
          {day.stops.map((stop) => (
            <StopRow
              customer={lookups.customer(stop.customerId)?.name}
              key={stop.id}
              showModule={showModule}
              stop={stop}
            />
          ))}
        </ol>
      ) : (
        // The week below has stops, so an empty today is one quiet line, not a second empty card.
        <p className="flex items-center gap-2.5 text-muted-foreground text-sm">
          <CalendarCheck2Icon aria-hidden="true" className="size-4 shrink-0" />
          {firstName(member.name)} has no visits or jobs today.
        </p>
      )}
    </SectionCard>
  );
}

/**
 * Nothing today and nothing this week: one calm card instead of two empty ones. "Yet" only for someone with no
 * visits behind them — an owner with 74 completed visits simply has a quiet week.
 */
export function ScheduleEmptySection({ member }: { member: TeamMember }): ReactElement {
  const name = firstName(member.name);
  const seasoned = member.stats.visitsCompleted + member.stats.jobsCompleted > 0;
  return (
    <SectionCard action={<CardLink to={paths.app.schedule}>Open schedule</CardLink>} description="Today and the next 7 days" title="Schedule">
      <EmptyState
        compact
        description={
          seasoned
            ? `${name} has no visits or jobs booked today or in the next 7 days.`
            : `${name}’s visits and jobs show here as soon as dispatch books them.`
        }
        icon={CalendarClockIcon}
        title={seasoned ? "Nothing booked this week" : "Nothing booked yet"}
      />
    </SectionCard>
  );
}

interface UpcomingDay {
  date: Date;
  stops: Appointment[];
  minutes: number;
}

/** The next seven days after today, grouped by day; days with nothing booked are left out. */
export function UpcomingSection({
  member,
  appointments,
  now,
}: {
  member: TeamMember;
  appointments: readonly Appointment[];
  now: number;
}): ReactElement {
  const lookups = useLookups();
  const showModule = useEnabledModules().length > 1;
  const days = useMemo((): UpcomingDay[] => {
    const tomorrow = addDays(startOfDay(now), 1);
    return Array.from({ length: 7 }, (_, index) => addDays(tomorrow, index))
      .map((date) => {
        const stops = appointments.filter((stop) => isSameDay(new Date(stop.start), date));
        return {
          date,
          stops,
          minutes: stops.filter(countsTowardDay).reduce((sum, stop) => sum + appointmentMinutes(stop), 0),
        };
      })
      .filter((day) => day.stops.length > 0);
  }, [appointments, now]);
  const total = days.reduce((sum, day) => sum + day.stops.filter(countsTowardDay).length, 0);

  return (
    <SectionCard
      description={total > 0 ? `${plural(total, "stop")} over the next 7 days` : "Next 7 days"}
      flush={days.length > 0}
      title="Upcoming"
    >
      {days.length > 0 ? (
        <div>
          {days.map((day) => (
            <section aria-label={dayLabel(day.date)} key={day.date.toISOString()}>
              <h3 className="flex items-center justify-between gap-3 border-b bg-muted/56 px-4 py-1.5 font-medium text-muted-foreground text-xs sm:px-5">
                <span>{dayLabel(day.date)}</span>
                <span className="nums font-normal">
                  {loadLabel(day.stops.filter(countsTowardDay).length, day.minutes)}
                </span>
              </h3>
              <ol className="divide-y border-b last:border-b-0 [section:last-child_&]:border-b-0">
                {day.stops.map((stop) => (
                  <StopRow
                    customer={lookups.customer(stop.customerId)?.name}
                    key={stop.id}
                    showModule={showModule}
                    stop={stop}
                  />
                ))}
              </ol>
            </section>
          ))}
        </div>
      ) : (
        <EmptyState
          compact
          description={`Nothing is booked for ${firstName(member.name)} in the next week yet.`}
          icon={CalendarClockIcon}
          title="An open week"
        />
      )}
    </SectionCard>
  );
}

import { CalendarPlusIcon, CalendarX2Icon, CheckIcon } from "lucide-react";
import { Fragment, type ReactElement, type ReactNode, useLayoutEffect, useRef } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { EmptyState } from "@/components/shared/empty-state";
import { ModuleDot } from "@/components/shared/module-badge";
import { AvatarStack } from "@/components/shared/person";
import { SectionCard } from "@/components/shared/section-card";
import { AppointmentStatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { duration, number, time } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useEnabledModules, useLookups } from "@/store";
import type { Appointment, AppointmentStatus } from "@/types";
import { CardLink, CardScroll } from "./card-parts";
import type { TodaySchedule } from "./selectors";
import { useTodaySchedule } from "./use-dashboard-metrics";

const MINUTE = 60_000;

/** The list's own top padding (`py-1.5`): a scrolled list starts its first row this far down. */
const LIST_PADDING = 6;

/**
 * Statuses that earn a badge: what is live and what fell through. "Scheduled"
 * and "Confirmed" are a day's resting states and finished stops carry a check,
 * so a calm day reads as a calm list rather than a column of chips.
 */
const BADGED: ReadonlySet<AppointmentStatus> = new Set(["en_route", "in_progress", "cancelled", "no_show"]);

/**
 * "11 booked · 4 done · 1 active · 6 to go". Each part stays whole and carries its "·" in front, so where the
 * card is narrow the line breaks between parts — never inside one, and never after a dangling "·".
 */
function summary({ stops, done, active, upcoming, dropped }: TodaySchedule): ReactNode {
  const parts = [`${number(stops.length - dropped)} booked`];
  if (done > 0) parts.push(`${number(done)} done`);
  if (active > 0) parts.push(`${number(active)} active`);
  if (upcoming > 0) parts.push(`${number(upcoming)} to go`);
  return parts.map((part, index) => (
    <Fragment key={part}>
      {index > 0 && " "}
      <span className="whitespace-nowrap">{index > 0 ? `· ${part}` : part}</span>
    </Fragment>
  ));
}

/** The second line of the time column: what matters about this stop right now. */
function timing(appointment: Appointment, now: number, isNext: boolean): string {
  const start = Date.parse(appointment.start);
  const end = Date.parse(appointment.end);
  if ((appointment.status === "in_progress" || appointment.status === "en_route") && end > now) {
    return `${duration(Math.max(1, Math.round((end - now) / MINUTE)))} left`;
  }
  if (isNext && start > now) return `in ${duration(Math.max(1, Math.round((start - now) / MINUTE)))}`;
  return `to ${time(appointment.end)}`;
}

export function TodayCard({ className }: { className?: string }): ReactElement {
  const schedule = useTodaySchedule();
  const { stops, nowIndex, now } = schedule;

  return (
    <SectionCard
      action={<CardLink to={paths.app.schedule}>Open schedule</CardLink>}
      className={className}
      contentClassName="flex flex-col"
      description={stops.length > 0 ? summary(schedule) : "Nothing booked yet"}
      flush={stops.length > 0}
      title="Today"
    >
      {stops.length > 0 ? (
        <TodayList now={now} nowIndex={nowIndex} stops={stops} />
      ) : (
        <EmptyState
          action={
            <Button render={<Link to={paths.app.appointmentNew()} />} size="sm" variant="outline">
              <CalendarPlusIcon aria-hidden="true" />
              Book a site visit
            </Button>
          }
          className="my-auto"
          compact
          description="Visits and jobs booked for today line up here, with who is on each."
          icon={CalendarX2Icon}
          title="A clear day"
        />
      )}
    </SectionCard>
  );
}

function TodayList({ stops, nowIndex, now }: { stops: Appointment[]; nowIndex: number; now: number }): ReactElement {
  const lookups = useLookups();
  // One trade has nothing to tell apart, so its rows skip the module dot.
  const showModule = useEnabledModules().length > 1;
  const marker = useRef<HTMLLIElement>(null);

  // Keep the present in view: one whole row of what already happened sits above the "now" line,
  // flush with the top of the list rather than cut by it. Runs again only when the line moves to
  // another slot (a visit starts) or the day's list changes.
  const stopCount = stops.length;
  useLayoutEffect(() => {
    const line = marker.current;
    const viewport = line?.closest<HTMLElement>('[data-slot="scroll-area-viewport"]');
    if (!line || !viewport || stopCount === 0) return;
    const anchor = line.previousElementSibling ?? line;
    const offset = anchor.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
    viewport.scrollTop += offset - LIST_PADDING;
  }, [nowIndex, stopCount]);

  const rows = stops.map((appointment, index) => (
    <TodayRow
      appointment={appointment}
      crew={appointment.assigneeIds.flatMap((id) => lookups.member(id) ?? [])}
      customer={lookups.customer(appointment.customerId)?.name}
      isNext={index === nowIndex}
      key={appointment.id}
      now={now}
      showModule={showModule}
    />
  ));
  const clock = time(new Date(now));
  const nowLine = (
    <li aria-label={`Now, ${clock}`} className="flex items-center gap-3 px-4 py-1 sm:px-5" key="now" ref={marker}>
      <span className="nums w-[4.5rem] shrink-0 font-medium text-brand text-xs">{clock}</span>
      <span aria-hidden="true" className="relative h-px flex-1 bg-brand/40">
        <span className="absolute top-1/2 left-0 size-1.5 -translate-y-1/2 rounded-full bg-brand" />
      </span>
    </li>
  );
  rows.splice(nowIndex, 0, nowLine);

  // Six rows (3.5rem each), the now line (1.5rem) and the list's padding (0.75rem): whether the list
  // is scrolled to the present or as far down as it goes, its top edge falls between two rows.
  return (
    <CardScroll className="max-h-[23.25rem] flex-1">
      <ol className="@container flex flex-col py-1.5">{rows}</ol>
    </CardScroll>
  );
}

function TodayRow({
  appointment,
  customer,
  crew,
  isNext,
  now,
  showModule,
}: {
  appointment: Appointment;
  customer: string | undefined;
  crew: { name: string; initials: string; hue: number }[];
  isNext: boolean;
  now: number;
  showModule: boolean;
}): ReactElement {
  const settled = appointment.status === "completed";
  const dropped = appointment.status === "cancelled" || appointment.status === "no_show";

  return (
    <li>
      <Link
        className="group flex min-h-14 items-center gap-3 px-4 py-2 outline-none transition-colors duration-150 hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-5"
        to={paths.app.appointment(appointment.id)}
      >
        <span className="flex w-[4.5rem] shrink-0 flex-col">
          <span className={cn("nums font-medium text-sm leading-5", (settled || dropped) && "text-muted-foreground")}>
            {time(appointment.start)}
          </span>
          <span className="nums truncate text-muted-foreground text-xs leading-4">
            {timing(appointment, now, isNext)}
          </span>
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex min-w-0 items-center gap-2">
            {showModule && <ModuleDot moduleId={appointment.moduleId} />}
            <span
              className={cn(
                "truncate font-medium text-sm leading-5",
                settled && "text-muted-foreground",
                dropped && "text-muted-foreground line-through decoration-muted-foreground/60",
              )}
            >
              {appointment.title}
            </span>
          </span>
          <span className={cn("truncate text-muted-foreground text-xs leading-4", showModule && "ps-4")}>
            {customer ?? "Customer"}
          </span>
        </span>
        {crew.length > 0 && (
          <AvatarStack className="hidden shrink-0 @sm:flex" max={2} people={crew} size="xs" />
        )}
        {settled ? (
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <CheckIcon aria-hidden="true" className="size-3" strokeWidth={3} />
            <span className="sr-only">Completed</span>
          </span>
        ) : (
          BADGED.has(appointment.status) && (
            <AppointmentStatusBadge className="shrink-0" size="sm" status={appointment.status} />
          )
        )}
      </Link>
    </li>
  );
}

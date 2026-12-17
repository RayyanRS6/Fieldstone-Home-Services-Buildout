import { CalendarPlusIcon, CalendarX2Icon, CheckIcon } from "lucide-react";
import { type CSSProperties, memo, type ReactElement } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { ModuleDot } from "@/components/shared/module-badge";
import { AvatarStack } from "@/components/shared/person";
import { SectionCard } from "@/components/shared/section-card";
import { AppointmentStatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { APPOINTMENT_TYPE } from "@/data/labels";
import { APPOINTMENT_KIND_ICON } from "@/features/field/lib/appointment-kind";
import { dayLabel, longDate, plural, time } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useLookups } from "@/store";
import type { Appointment } from "@/types";
import { type AgendaDay, bookedMinutes, isDropped } from "./selectors";
import { clockLabel, hoursLabel, minutesOfDay } from "./time";

/** The end time, without its AM/PM when the start already says it: "to 9:30" · "to 1:00 PM". */
function untilLabel(appointment: Appointment): string {
  const start = new Date(appointment.start);
  const end = new Date(appointment.end);
  const samePeriod = start.getHours() < 12 === end.getHours() < 12;
  return samePeriod ? clockLabel(minutesOfDay(end)) : time(end);
}

const AgendaRow = memo(function AgendaRow({
  appointment,
  showModule,
  highlighted,
  onOpen,
}: {
  appointment: Appointment;
  showModule: boolean;
  highlighted: boolean;
  onOpen: (appointmentId: string) => void;
}): ReactElement {
  const lookups = useLookups();
  const customer = lookups.customer(appointment.customerId);
  const crew = appointment.assigneeIds.flatMap((id) => lookups.member(id) ?? []);
  const Icon = APPOINTMENT_KIND_ICON[appointment.type];
  const done = appointment.status === "completed";
  const dropped = isDropped(appointment);

  return (
    <li>
      <button
        className={cn(
          "group flex min-h-16 w-full items-start gap-3 px-4 py-3 text-start outline-none sm:items-center transition-colors duration-150 hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-5",
          highlighted && "bg-brand/6 dark:bg-brand/12",
        )}
        data-appointment-id={appointment.id}
        data-testid="schedule-agenda-row"
        onClick={() => onOpen(appointment.id)}
        type="button"
      >
        <span className="flex w-[4.5rem] shrink-0 flex-col whitespace-nowrap">
          <span className={cn("nums font-medium text-sm leading-5", (done || dropped) && "text-muted-foreground")}>
            {time(appointment.start)}
          </span>
          <span className="nums text-muted-foreground text-xs leading-4">to {untilLabel(appointment)}</span>
        </span>
        <span
          className="hidden size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground sm:flex"
          title={APPOINTMENT_TYPE[appointment.type].label}
        >
          {done ? (
            <CheckIcon aria-hidden="true" className="size-4" strokeWidth={2.5} />
          ) : (
            <Icon aria-hidden="true" className="size-4" />
          )}
        </span>
        <span className="sr-only">{APPOINTMENT_TYPE[appointment.type].label}</span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex min-w-0 items-start gap-2 sm:items-center">
            {showModule && <ModuleDot className="max-sm:mt-1.5" moduleId={appointment.moduleId} />}
            <span
              className={cn(
                "text-pretty font-medium text-sm leading-5 max-sm:line-clamp-2 sm:truncate",
                (done || dropped) && "text-muted-foreground",
                dropped && "line-through decoration-muted-foreground/60",
              )}
            >
              {/* A wrapped title keeps "— Day 3 of 6" together instead of orphaning the last number. */}
              {appointment.title
                .replaceAll(" — ", " — ")
                .replace(/Day (\d+) of (\d+)$/, "Day $1 of $2")}
            </span>
          </span>
          <span className={cn("truncate text-muted-foreground text-xs leading-4", showModule && "ps-4")}>
            {customer?.name ?? "Customer"}
            {appointment.address.city ? ` · ${appointment.address.city}` : ""}
          </span>
          {/* Phones: status and crew on their own line, so the title gets the full width. */}
          <span className={cn("mt-2 flex items-center gap-2 sm:hidden", showModule && "ps-4")}>
            <AppointmentStatusBadge size="sm" status={appointment.status} />
            {crew.length > 0 && <AvatarStack max={3} people={crew} size="xs" />}
          </span>
        </span>
        <span className="hidden shrink-0 items-center gap-3 sm:flex">
          {crew.length > 0 && <AvatarStack max={3} people={crew} size="xs" />}
          <AppointmentStatusBadge size="sm" status={appointment.status} />
        </span>
      </button>
    </li>
  );
});

export interface AgendaListProps {
  days: readonly AgendaDay[];
  /** Show the industry dot (more than one module). */
  showModule: boolean;
  highlightId: string | undefined;
  onOpen: (appointmentId: string) => void;
  onNew: () => void;
}

/**
 * Two weeks ahead, grouped by day: Today, Tomorrow, then dates. Day headings
 * stick under the top bar while their day scrolls past — the phone's schedule.
 */
export function AgendaList({ days, showModule, highlightId, onOpen, onNew }: AgendaListProps): ReactElement {
  if (days.length === 0) {
    return (
      <SectionCard>
        <EmptyState
          action={
            <Button onClick={onNew} size="sm" variant="outline">
              <CalendarPlusIcon aria-hidden="true" />
              New appointment
            </Button>
          }
          description="Site visits, jobs and follow-ups for the next two weeks line up here, day by day."
          icon={CalendarX2Icon}
          title="Nothing booked yet"
        />
      </SectionCard>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-5" data-testid="schedule-agenda">
      {days.map(({ day, appointments }, index) => {
        const label = dayLabel(day);
        const named = label === "Today" || label === "Tomorrow" || label === "Yesterday";
        const active = appointments.filter((appointment) => !isDropped(appointment));
        return (
          <section
            aria-label={named ? `${label}, ${longDate(day)}` : longDate(day)}
            className={cn(index < 8 && "animate-enter")}
            key={day.getTime()}
            style={{ "--i": index } as CSSProperties}
          >
            {/* Sticks under the top bar; a status banner scrolls away, so it is not part of the offset. */}
            <header className="sticky top-[calc(var(--shell-top)-var(--shell-banner,0px))] z-10 -mx-1 mb-2 flex items-baseline justify-between gap-3 bg-background/90 px-1 py-1.5 backdrop-blur-sm">
              <h2 className="min-w-0 truncate font-semibold text-sm">
                {named ? label : longDate(day)}
                {named && <span className="ms-2 font-normal text-muted-foreground">{longDate(day)}</span>}
              </h2>
              <span className="nums shrink-0 text-muted-foreground text-xs">
                {plural(active.length, "appointment")}
                {active.length > 0 && ` · ${hoursLabel(bookedMinutes(active))} booked`}
              </span>
            </header>
            <Card className="overflow-clip">
              <ul className="flex flex-col divide-y">
                {appointments.map((appointment) => (
                  <AgendaRow
                    appointment={appointment}
                    highlighted={highlightId === appointment.id}
                    key={appointment.id}
                    onOpen={onOpen}
                    showModule={showModule}
                  />
                ))}
              </ul>
            </Card>
          </section>
        );
      })}
    </div>
  );
}

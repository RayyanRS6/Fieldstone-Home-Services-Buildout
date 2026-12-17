import { format, isToday } from "date-fns";
import { CheckIcon } from "lucide-react";
import { memo, type ReactElement } from "react";
import { AvatarStack } from "@/components/shared/person";
import { MODULE_BY_ID } from "@/data/modules";
import { APPOINTMENT_KIND_ICON } from "@/features/field/lib/appointment-kind";
import { longDate, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useLookups } from "@/store";
import type { Appointment } from "@/types";
import { appointmentsOn, bookedMinutes, isDropped } from "./selectors";
import { clockLabel, hoursLabel, minutesOfDay, weekOf } from "./time";

const WeekChip = memo(function WeekChip({
  appointment,
  highlighted,
  onOpen,
}: {
  appointment: Appointment;
  highlighted: boolean;
  onOpen: (appointmentId: string) => void;
}): ReactElement {
  const lookups = useLookups();
  const crew = appointment.assigneeIds.flatMap((id) => lookups.member(id) ?? []);
  const customer = lookups.customer(appointment.customerId)?.name ?? "Customer";
  const Icon = APPOINTMENT_KIND_ICON[appointment.type];
  const done = appointment.status === "completed";
  const dropped = isDropped(appointment);
  const start = new Date(appointment.start);

  return (
    <li>
      <button
        className={cn(
          "relative flex w-full flex-col gap-0.5 overflow-hidden rounded-lg border py-1.5 ps-2.5 pe-2 text-start shadow-xs/5 outline-none transition-colors duration-150 hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring",
          done ? "bg-muted/60" : dropped ? "border-dashed bg-transparent" : "bg-card",
          highlighted && "ring-2 ring-brand",
        )}
        data-appointment-id={appointment.id}
        data-testid="schedule-week-chip"
        onClick={() => onOpen(appointment.id)}
        type="button"
      >
        <span
          aria-hidden="true"
          className={cn(
            "absolute inset-y-0 start-0 w-[3px]",
            MODULE_BY_ID[appointment.moduleId].tone.solid,
            (done || dropped) && "opacity-40",
          )}
        />
        <span className="flex min-w-0 items-center gap-1">
          <span className="nums truncate whitespace-nowrap text-[11px] text-muted-foreground leading-4">
            {clockLabel(minutesOfDay(start))} {format(start, "a")}
          </span>
          {/* Narrow tablet columns keep the time whole; the surface already says done. */}
          {done ? (
            <CheckIcon aria-hidden="true" className="ms-auto size-3 shrink-0 text-muted-foreground md:max-xl:hidden" strokeWidth={2.75} />
          ) : (
            <Icon aria-hidden="true" className="ms-auto size-3 shrink-0 text-muted-foreground/80 md:max-xl:hidden" />
          )}
        </span>
        <span
          className={cn(
            "line-clamp-2 font-medium text-[13px] leading-4",
            (done || dropped) && "text-muted-foreground",
            dropped && "line-through decoration-muted-foreground/60",
          )}
        >
          {appointment.title}
        </span>
        <span className="mt-0.5 flex min-w-0 items-center gap-1.5">
          {crew.length > 0 && <AvatarStack className="shrink-0" max={2} people={crew} size="xs" />}
          <span className="truncate text-[11px] text-muted-foreground leading-4">{customer}</span>
        </span>
      </button>
    </li>
  );
});

export interface WeekViewProps {
  date: Date;
  /** Filtered like the rest of the view. */
  appointments: readonly Appointment[];
  highlightId: string | undefined;
  onOpen: (appointmentId: string) => void;
  /** A day heading switches to the Day board for that date. */
  onOpenDay: (day: Date) => void;
}

/** Monday to Sunday of the date in view: compact chips in time order, day totals up top, today marked. */
export function WeekView({ date, appointments, highlightId, onOpen, onOpenDay }: WeekViewProps): ReactElement {
  return (
    <div
      className="min-h-0 flex-1 md:grid md:grid-cols-7 md:overflow-y-auto md:overscroll-contain"
      data-testid="schedule-week"
    >
      {weekOf(date).map((day) => {
        const list = appointmentsOn(appointments, day).sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
        const active = list.filter((appointment) => !isDropped(appointment));
        const today = isToday(day);
        return (
          <section
            aria-label={longDate(day)}
            className={cn(
              "flex min-w-0 flex-col border-b last:border-b-0 md:border-b-0 md:border-s md:first:border-s-0",
              today && "bg-accent/30",
            )}
            key={day.getTime()}
          >
            <button
              className={cn(
                "group z-10 flex items-center gap-2 border-b px-3 py-2.5 text-start outline-none transition-colors duration-150 hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset md:sticky md:top-0 md:flex-col md:items-start md:gap-0.5",
                today ? "bg-[color-mix(in_oklab,var(--accent)_30%,var(--card))]" : "bg-card",
              )}
              data-testid="schedule-week-day"
              onClick={() => onOpenDay(day)}
              title={`Open ${longDate(day)} on the day board`}
              type="button"
            >
              <span className="flex items-baseline gap-1.5">
                <span className={cn("font-medium text-xs", today ? "text-brand" : "text-muted-foreground")}>
                  {format(day, "EEE")}
                </span>
                <span className={cn("nums font-semibold text-lg leading-6 tracking-tight", today && "text-brand")}>
                  {format(day, "d")}
                </span>
              </span>
              <span className="nums ms-auto whitespace-nowrap text-muted-foreground text-xs md:ms-0">
                {active.length > 0 ? plural(active.length, "booking") : "Free"}
                {/* The hours only where the column has room for them. */}
                {active.length > 0 && <span className="md:max-xl:hidden"> · {hoursLabel(bookedMinutes(active))}</span>}
              </span>
            </button>
            {list.length > 0 ? (
              <ol className="flex flex-col gap-1.5 p-2">
                {list.map((appointment) => (
                  <WeekChip
                    appointment={appointment}
                    highlighted={highlightId === appointment.id}
                    key={appointment.id}
                    onOpen={onOpen}
                  />
                ))}
              </ol>
            ) : (
              <p className="px-3 py-3 text-muted-foreground/72 text-xs max-md:hidden">Nothing booked</p>
            )}
          </section>
        );
      })}
    </div>
  );
}

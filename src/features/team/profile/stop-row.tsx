import { CheckIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { ModuleDot } from "@/components/shared/module-badge";
import { AppointmentStatusBadge } from "@/components/shared/status-badge";
import { APPOINTMENT_TYPE } from "@/data/labels";
import { APPOINTMENT_KIND_ICON } from "@/features/field/lib/appointment-kind";
import { duration, time } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Appointment, AppointmentStatus } from "@/types";
import { appointmentMinutes } from "../lib/selectors";

/** Live and fallen-through stops get a badge; finished ones a check; a calm day stays calm. */
const BADGED: ReadonlySet<AppointmentStatus> = new Set(["en_route", "in_progress", "cancelled", "no_show"]);

/**
 * One stop on someone's day: time, what and for whom, and its state.
 * Opens the appointment on the schedule.
 */
export function StopRow({
  stop,
  customer,
  showModule,
}: {
  stop: Appointment;
  customer: string | undefined;
  showModule: boolean;
}): ReactElement {
  const Icon = APPOINTMENT_KIND_ICON[stop.type];
  const settled = stop.status === "completed";
  const dropped = stop.status === "cancelled" || stop.status === "no_show";

  return (
    <li>
      <Link
        className="flex min-h-14 items-center gap-3 px-4 py-2 outline-none transition-colors duration-150 hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-5"
        to={paths.app.appointment(stop.id)}
      >
        <span className="flex w-[4.5rem] shrink-0 flex-col">
          <span className={cn("nums font-medium text-sm leading-5", (settled || dropped) && "text-muted-foreground")}>
            {time(stop.start)}
          </span>
          <span className="nums text-muted-foreground text-xs leading-4">{duration(appointmentMinutes(stop))}</span>
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex min-w-0 items-center gap-2">
            {showModule && <ModuleDot moduleId={stop.moduleId} />}
            <span
              className={cn(
                "truncate font-medium text-sm leading-5",
                settled && "text-muted-foreground",
                dropped && "text-muted-foreground line-through decoration-muted-foreground/60",
              )}
            >
              {stop.title}
            </span>
          </span>
          <span className={cn("flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs leading-4", showModule && "ps-4")}>
            <Icon aria-hidden="true" className="size-3 shrink-0" />
            <span className="truncate">
              {APPOINTMENT_TYPE[stop.type].label}
              {customer && <> · {customer}</>}
            </span>
          </span>
        </span>
        {settled ? (
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <CheckIcon aria-hidden="true" className="size-3" strokeWidth={3} />
            <span className="sr-only">Completed</span>
          </span>
        ) : (
          BADGED.has(stop.status) && <AppointmentStatusBadge className="shrink-0" size="sm" status={stop.status} />
        )}
      </Link>
    </li>
  );
}

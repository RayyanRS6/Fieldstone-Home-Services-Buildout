import { format, isSameDay } from "date-fns";
import { CheckIcon, ChevronRightIcon, SunIcon } from "lucide-react";
import { type CSSProperties, Fragment, type ReactElement } from "react";
import { Link } from "react-router";
import { ModuleDot } from "@/components/shared/module-badge";
import { AppointmentStatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { APPOINTMENT_TYPE } from "@/data/labels";
import { APPOINTMENT_KIND_ICON } from "@/features/field/lib/appointment-kind";
import { isOpenStop, stopPath } from "@/features/field/lib/appointments";
import { plural, time } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useEnabledModules, useLookups } from "@/store";
import type { Appointment } from "@/types";
import { agendaSummaryLine, relativeDayName, summarizeAgenda, type UpcomingDay } from "./schedule-model";

const ROW =
  "flex w-full min-w-0 items-start gap-3 px-4 py-3.5 text-left outline-none transition-[background-color] duration-150 ease-(--ease-out-quint) hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:bg-accent/60";

function AgendaRow({ stop, index, showModule }: { stop: Appointment; index: number; showModule: boolean }): ReactElement {
  const lookups = useLookups();
  const customer = lookups.customer(stop.customerId);
  const KindIcon = APPOINTMENT_KIND_ICON[stop.type];
  const quiet = !isOpenStop(stop);
  const cancelled = stop.status === "cancelled";

  return (
    <li
      className="animate-enter border-t first:border-t-0 [[data-now]+&]:border-t-0"
      style={{ "--i": Math.min(index, 8) } as CSSProperties}
    >
      <Link className={ROW} to={stopPath(stop)}>
        <span className="w-[4.75rem] shrink-0 whitespace-nowrap">
          <span className={cn("nums block font-medium text-[15px] leading-6", quiet && "text-muted-foreground")}>
            {time(stop.start)}
          </span>
          <span className="nums block text-[13px] text-muted-foreground leading-5">{time(stop.end)}</span>
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-h-6 min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground leading-5">
            <KindIcon aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="truncate">{APPOINTMENT_TYPE[stop.type].label}</span>
            {showModule && <ModuleDot className="shrink-0" moduleId={stop.moduleId} />}
            {stop.status === "completed" ? (
              // Finished stops stay quiet: a check, not a green badge on every past row.
              <span className="ms-auto inline-flex shrink-0 items-center gap-1">
                <CheckIcon aria-hidden="true" className="size-3.5" />
                Done
              </span>
            ) : (
              stop.status !== "scheduled" && <AppointmentStatusBadge className="ms-auto shrink-0" status={stop.status} />
            )}
          </span>
          <span
            className={cn(
              "line-clamp-2 text-balance font-medium text-[15px] leading-5",
              quiet && "text-muted-foreground",
              cancelled && "line-through decoration-muted-foreground/48",
            )}
          >
            {/* A no-break space keeps an em dash at the end of the first line, never opening the second. */}
            {stop.title.replaceAll(" — ", " — ")}
          </span>
          <span className="truncate text-[13px] text-muted-foreground leading-5">
            {customer ? `${customer.name} · ` : ""}
            {stop.address.line1}
          </span>
        </span>
        <ChevronRightIcon aria-hidden="true" className="-me-1 size-4.5 shrink-0 self-center text-muted-foreground/64" />
      </Link>
    </li>
  );
}

function NowLine({ now }: { now: number }): ReactElement {
  const label = time(new Date(now));
  return (
    <li aria-label={`Now, ${label}`} className="flex items-center gap-2 px-4 py-1" data-now="">
      <span className="nums w-[4.25rem] shrink-0 font-semibold text-[13px] text-brand leading-5">{label}</span>
      <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-brand" />
      <span aria-hidden="true" className="h-px min-w-0 flex-1 bg-brand/56" />
    </li>
  );
}

function EmptyDay({
  day,
  today,
  next,
  onSelect,
}: {
  day: Date;
  today: Date;
  next: UpcomingDay | undefined;
  onSelect: (day: Date) => void;
}): ReactElement {
  const past = day < today;
  return (
    <section className="flex animate-enter flex-col items-center gap-4 rounded-2xl border bg-card px-5 py-7 text-center text-card-foreground shadow-xs/5">
      <span className="flex size-12 items-center justify-center rounded-full bg-muted text-foreground">
        <SunIcon aria-hidden="true" className="size-6" />
      </span>
      <div className="flex flex-col gap-1">
        <h3 className="text-balance font-semibold text-lg leading-6 tracking-tight">
          {past ? "Nothing was scheduled" : "Nothing scheduled — enjoy the day"}
        </h3>
        <p className="text-pretty text-[15px] text-muted-foreground leading-6">
          {past
            ? `You had no stops on ${format(day, "EEEE, MMMM d")}.`
            : "Anything dispatch books for you shows up here right away."}
        </p>
      </div>
      {next && (
        <Button
          className="h-11 px-4 text-[15px] sm:h-11 sm:text-[15px]"
          onClick={() => onSelect(next.day)}
          variant="outline"
        >
          Next: {relativeDayName(next.day, today) ?? format(next.day, "EEE, MMM d")} · {plural(next.stops.length, "stop")}
          <ChevronRightIcon aria-hidden="true" />
        </Button>
      )}
    </section>
  );
}

/** Where the "now" line goes on today's agenda: before the first stop that starts later. */
function nowIndexOf(stops: readonly Appointment[], now: number): number {
  const index = stops.findIndex((stop) => new Date(stop.start).getTime() > now);
  return index === -1 ? stops.length : index;
}

export interface DayAgendaProps {
  day: Date;
  today: Date;
  now: number;
  /** The day's stops in time order, cancelled ones included. */
  stops: readonly Appointment[];
  /** The next day with stops, offered from an empty day. */
  next: UpcomingDay | undefined;
  onSelect: (day: Date) => void;
}

/**
 * The selected day for the signed-in technician: a heading, one summary line
 * and every stop in time order, each opening its visit or job.
 */
export function DayAgenda({ day, today, now, stops, next, onSelect }: DayAgendaProps): ReactElement {
  const showModule = useEnabledModules().length > 1;
  const relative = relativeDayName(day, today);
  const isToday = isSameDay(day, today);
  const summary = summarizeAgenda(stops);
  const nowIndex = isToday ? nowIndexOf(stops, now) : -1;

  return (
    <section aria-labelledby="agenda-heading" className="flex min-w-0 flex-col gap-2.5">
      <div className="flex flex-col gap-0.5 px-1">
        <h2 className="font-semibold text-[15px] tracking-tight" id="agenda-heading">
          {relative ?? format(day, "EEEE")}
          <span className="font-normal text-muted-foreground"> · {format(day, relative ? "EEEE, MMMM d" : "MMMM d")}</span>
        </h2>
        {stops.length > 0 && <p className="nums text-[13px] text-muted-foreground leading-5">{agendaSummaryLine(summary)}</p>}
      </div>

      {stops.length === 0 ? (
        <EmptyDay day={day} next={next} onSelect={onSelect} today={today} />
      ) : (
        <ol
          aria-label={`Stops on ${format(day, "EEEE, MMMM d")}`}
          className="min-w-0 overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-xs/5"
        >
          {stops.map((stop, index) => (
            <Fragment key={stop.id}>
              {index === nowIndex && <NowLine now={now} />}
              <AgendaRow index={index} showModule={showModule} stop={stop} />
            </Fragment>
          ))}
          {nowIndex === stops.length && <NowLine now={now} />}
        </ol>
      )}
    </section>
  );
}

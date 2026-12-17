import { isToday, startOfToday } from "date-fns";
import { CircleCheckIcon, DownloadIcon } from "lucide-react";
import { type ReactElement, type ReactNode, useMemo } from "react";
import { ModuleDot } from "@/components/shared/module-badge";
import { PersonAvatar } from "@/components/shared/person";
import { APPOINTMENT_TYPE } from "@/data/labels";
import { dayLabel, plural, relativeTime, time } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useCurrentCompany, useFieldMember, useLookups, useWorkspaceSlice } from "@/store";
import type { Appointment, AppointmentStatus } from "@/types";
import { PREVIEW_RISE } from "./preview-window";

const OPEN_STATUSES: ReadonlySet<AppointmentStatus> = new Set(["scheduled", "confirmed", "en_route", "in_progress"]);
const STOPS = 3;

interface NextStops {
  stops: Appointment[];
  /** "Today", or the day of the first stop shown. */
  day: string;
  /** "3 stops left" · "Up next" · "All done". */
  heading: string;
}

/** Today's open stops for the technician — or, once the day is done, the next ones on the calendar. */
function nextStops(appointments: Appointment[], memberId: string): NextStops {
  const mine = appointments.filter((a) => a.assigneeIds.includes(memberId));
  const open = mine.filter((a) => OPEN_STATUSES.has(a.status));
  const today = open.filter((a) => isToday(new Date(a.start)));
  if (today.length > 0) {
    return { stops: today.slice(0, STOPS), day: dayLabel(new Date()), heading: `${plural(today.length, "stop")} left` };
  }
  const from = startOfToday();
  const upcoming = open.filter((a) => new Date(a.start) >= from).slice(0, STOPS);
  const first = upcoming.at(0);
  if (first) return { stops: upcoming, day: dayLabel(first.start), heading: "Up next" };
  // Nothing left: "All done" after a day's work — a new company's empty calendar is not a finished day.
  const workedToday = mine.some((a) => isToday(new Date(a.start)));
  return { stops: [], day: dayLabel(new Date()), heading: workedToday ? "All done" : "No stops yet" };
}

/** The most recently finished visit in the company — the news the office just received from the field. */
function lastCompleted(appointments: Appointment[]): Appointment | undefined {
  const now = Date.now();
  let latest: Appointment | undefined;
  for (const appointment of appointments) {
    const end = new Date(appointment.end).getTime();
    if (appointment.status !== "completed" || end > now) continue;
    if (!latest || end > new Date(latest.end).getTime()) latest = appointment;
  }
  return latest;
}

function FloatingNote({
  icon,
  title,
  detail,
  className,
}: {
  icon: ReactNode;
  title: string;
  detail: string;
  className?: string;
}): ReactElement {
  return (
    <div
      className={cn(
        "absolute z-10 hidden w-40 items-start gap-1.5 rounded-xl border bg-popover px-2 py-2.5 text-popover-foreground shadow-lg/5 @lg:flex",
        PREVIEW_RISE,
        className,
      )}
    >
      {icon}
      <span className="min-w-0">
        <span className="block truncate font-medium text-[0.6875rem]">{title}</span>
        <span className="block truncate text-[0.625rem] text-muted-foreground">{detail}</span>
      </span>
    </div>
  );
}

/** A phone running the technician app: the signed-in tech's next stops. */
export function FieldPreview(): ReactElement {
  const member = useFieldMember();
  const { ghl } = useCurrentCompany();
  // While GoHighLevel is disconnected or not set up yet, changes wait in a queue instead of syncing.
  const ghlLive = ghl.status === "connected" || ghl.status === "degraded";
  const appointments = useWorkspaceSlice("appointments");
  const { customer } = useLookups();
  const { stops, day, heading } = useMemo(() => nextStops(appointments, member.id), [appointments, member.id]);
  const completed = useMemo(() => lastCompleted(appointments), [appointments]);

  return (
    <>
      <div
        className={cn(
          "absolute top-4 -bottom-10 left-1/2 w-50 -translate-x-1/2 rounded-[2rem] border bg-card p-1.5 shadow-xs/5 sm:top-5",
          PREVIEW_RISE,
        )}
      >
        <div className="flex h-full flex-col overflow-hidden rounded-[1.6rem] border bg-canvas">
          <span className="mx-auto mt-1.5 h-3.5 w-14 shrink-0 rounded-full bg-foreground/85 dark:bg-background" />
          <div className="flex items-start justify-between gap-2 px-3 pt-2.5">
            <span className="min-w-0">
              <span className="block text-[0.625rem] text-muted-foreground">{day}</span>
              <span className="block font-semibold text-[0.8125rem] tracking-tight">{heading}</span>
            </span>
            <PersonAvatar hue={member.hue} initials={member.initials} name={member.name} size="xs" />
          </div>
          <ol className="mt-2 flex flex-col gap-1.5 px-2">
            {stops.map((stop, index) => (
              <li
                className={cn("rounded-xl border bg-card p-2 shadow-xs/5", index === 0 && "border-brand/35")}
                key={stop.id}
              >
                <span className="flex items-center gap-1.5 text-[0.625rem] text-muted-foreground">
                  {index === 0 ? (
                    <span className="size-1.5 shrink-0 animate-pulse-ring rounded-full bg-brand text-brand" />
                  ) : (
                    <ModuleDot className="size-1.5" moduleId={stop.moduleId} />
                  )}
                  <span className="truncate">
                    <span className="nums">{time(stop.start)}</span> · {APPOINTMENT_TYPE[stop.type].label}
                  </span>
                </span>
                <span className="mt-0.5 block truncate font-medium text-[0.6875rem]">{stop.title}</span>
                <span className="block truncate text-[0.625rem] text-muted-foreground">
                  {customer(stop.customerId)?.name} · {stop.address.city}
                </span>
              </li>
            ))}
          </ol>
          {stops.length === 0 && (
            <p className="mx-2 mt-2 rounded-xl border border-dashed p-3 text-center text-[0.625rem] text-muted-foreground">
              Nothing on the calendar
            </p>
          )}
        </div>
      </div>
      {completed && (
        <FloatingNote
          // A little wider than the other note (growing away from the phone), so "Queued for GHL · Yesterday" fits.
          className="top-12 right-[calc(50%+5rem)] w-42"
          detail={`${ghlLive ? "Synced to GHL" : "Queued for GHL"} · ${relativeTime(completed.end)}`}
          icon={<CircleCheckIcon className="mt-px size-3.5 shrink-0 text-success" />}
          title={completed.type === "job" ? "Job completed" : "Visit completed"}
        />
      )}
      <FloatingNote
        className="top-28 left-[calc(50%+5rem)]"
        detail="Works offline, too"
        icon={<DownloadIcon className="mt-px size-3.5 shrink-0 text-muted-foreground" />}
        title="Installs on any phone"
      />
    </>
  );
}

import { CalendarPlusIcon, CalendarX2Icon, HistoryIcon, RefreshCwIcon } from "lucide-react";
import { type ReactElement, useMemo } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { ActivityFeed } from "@/components/shared/activity-feed";
import { EmptyState } from "@/components/shared/empty-state";
import { SyncDirectionIcon } from "@/components/shared/ghl";
import { AvatarStack } from "@/components/shared/person";
import { SectionCard } from "@/components/shared/section-card";
import { AppointmentStatusBadge } from "@/components/shared/status-badge";
import { SyncEventBadge } from "@/components/shell/sync-panel";
import { Button } from "@/components/ui/button";
import { APPOINTMENT_TYPE } from "@/data/labels";
import { dayLabel, number, relativeTime, timeRange } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useCurrentCompany, useLookups, useWorkspace } from "@/store";
import type { Appointment, SyncEvent } from "@/types";
import type { JobRow } from "../lib/rows";
import { jobTimeline } from "../lib/timeline";

function VisitRow({ appointment }: { appointment: Appointment }): ReactElement {
  const lookups = useLookups();
  const crew = appointment.assigneeIds.flatMap((id) => lookups.member(id) ?? []);
  const done = appointment.status === "completed" || appointment.status === "cancelled" || appointment.status === "no_show";
  return (
    <li>
      <Link
        className="flex min-h-14 items-center gap-3 px-4 py-2.5 outline-none transition-colors duration-150 hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-5"
        to={paths.app.appointment(appointment.id)}
      >
        <span className="flex w-32 shrink-0 flex-col">
          <span className={cn("font-medium text-sm leading-5", done && "text-muted-foreground")}>
            {dayLabel(appointment.start)}
          </span>
          <span className="nums text-muted-foreground text-xs leading-4">
            {timeRange(appointment.start, appointment.end)}
          </span>
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium text-sm leading-5">{appointment.title}</span>
          <span className="truncate text-muted-foreground text-xs leading-4">
            {APPOINTMENT_TYPE[appointment.type].label}
          </span>
        </span>
        {crew.length > 0 && <AvatarStack className="shrink-0 max-sm:hidden" max={3} people={crew} size="xs" />}
        <AppointmentStatusBadge className="shrink-0" size="sm" status={appointment.status} />
      </Link>
    </li>
  );
}

function SyncRow({ event, offline }: { event: SyncEvent; offline: boolean }): ReactElement {
  return (
    <li className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted">
        <SyncDirectionIcon className="size-3.5" direction={event.direction} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm leading-5" title={event.summary}>
          {event.summary}
        </span>
        <span className="truncate font-mono text-[11px] text-muted-foreground leading-4">{event.detail}</span>
      </span>
      <SyncEventBadge className="shrink-0" event={event} offline={offline} />
      <time className="nums w-14 shrink-0 text-right text-muted-foreground text-xs" dateTime={event.at}>
        {relativeTime(event.at)}
      </time>
    </li>
  );
}

/** Visits booked for the job, what GoHighLevel heard about it, and what the team did. */
export function ActivityTab({ row }: { row: JobRow }): ReactElement {
  const { job } = row;
  const ws = useWorkspace();
  const company = useCurrentCompany();
  const lookups = useLookups();
  const paused = company.status === "suspended";
  const offline = company.ghl.status === "disconnected" || company.ghl.status === "pending" || paused;

  const { upcoming, past } = useMemo(() => {
    const now = Date.now();
    const visits = ws.appointments.filter((appointment) => appointment.jobId === job.id);
    return {
      upcoming: visits.filter((appointment) => Date.parse(appointment.end) >= now),
      past: visits.filter((appointment) => Date.parse(appointment.end) < now).reverse(),
    };
  }, [ws.appointments, job.id]);

  // Sync events carry the record they are about: the job, its customer, lead and estimate, or one of its visits.
  const syncEvents = useMemo(() => {
    const records = new Set(
      [job.id, job.customerId, job.leadId, job.estimateId, ...upcoming.map((a) => a.id), ...past.map((a) => a.id)].filter(
        (id): id is string => Boolean(id),
      ),
    );
    return ws.syncEvents
      .filter((event) => (event.recordId ? records.has(event.recordId) : event.summary.includes(job.number)))
      .slice(0, 12);
  }, [ws.syncEvents, job, upcoming, past]);
  const activity = useMemo(
    () =>
      jobTimeline(job, {
        activity: ws.activity,
        expenses: ws.expenses,
        member: (id) => lookups.member(id),
        jobHref: paths.app.job(job.id),
      }),
    [job, ws.activity, ws.expenses, lookups],
  );

  const visitCount = upcoming.length + past.length;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <SectionCard
        action={
          <Button
            className="-me-2"
            render={<Link to={paths.app.appointmentNew({ type: "job", jobId: job.id })} />}
            size="sm"
            variant="ghost"
          >
            <CalendarPlusIcon aria-hidden="true" />
            Add appointment
          </Button>
        }
        description={
          visitCount > 0
            ? [upcoming.length > 0 && `${number(upcoming.length)} upcoming`, past.length > 0 && `${number(past.length)} past`]
                .filter(Boolean)
                .join(" · ")
            : "Crew days and visits booked against this job"
        }
        flush={visitCount > 0}
        title="Visits & crew days"
      >
        {visitCount > 0 ? (
          <div className="flex flex-col">
            {upcoming.length > 0 && (
              <>
                <h3 className="bg-muted/56 px-4 py-1.5 font-medium text-muted-foreground text-xs sm:px-5 dark:bg-muted/40">
                  Upcoming
                </h3>
                <ul className="divide-y">
                  {upcoming.map((appointment) => (
                    <VisitRow appointment={appointment} key={appointment.id} />
                  ))}
                </ul>
              </>
            )}
            {past.length > 0 && (
              <>
                <h3 className="border-t bg-muted/56 px-4 py-1.5 font-medium text-muted-foreground text-xs first:border-t-0 sm:px-5 dark:bg-muted/40">
                  Past
                </h3>
                <ul className="divide-y">
                  {past.map((appointment) => (
                    <VisitRow appointment={appointment} key={appointment.id} />
                  ))}
                </ul>
              </>
            )}
          </div>
        ) : (
          <EmptyState
            compact
            description="Book crew days from here; they show on the schedule and in each technician’s app."
            icon={CalendarX2Icon}
            title="Nothing booked"
          />
        )}
      </SectionCard>

      <div className="grid min-w-0 gap-4 2xl:grid-cols-2">
        <SectionCard
          description={
            paused
              ? "Paused while the workspace is suspended. Changes queue until it’s reactivated"
              : offline
                ? "Changes wait here until GoHighLevel is connected"
                : "Pushes and pulls for this job and its customer"
          }
          flush={syncEvents.length > 0}
          title="GoHighLevel sync"
        >
          {syncEvents.length > 0 ? (
            <ul className="divide-y">
              {syncEvents.map((event) => (
                <SyncRow event={event} key={event.id} offline={offline} />
              ))}
            </ul>
          ) : (
            <EmptyState
              compact
              description={
                paused
                  ? "Sync is paused while the workspace is suspended. Changes to this job queue and go out once it’s reactivated."
                  : offline
                    ? "GoHighLevel isn’t connected yet. Changes to this job will queue and sync once it is."
                    : "Status changes, notes and photos on this job sync to its opportunity in GoHighLevel."
              }
              icon={RefreshCwIcon}
              title="Nothing synced yet"
            />
          )}
        </SectionCard>

        <SectionCard description="What the team did on this job" title="Activity">
          {activity.length > 0 ? (
            <ActivityFeed dense items={activity} />
          ) : (
            <EmptyState
              compact
              description="Status changes, flagged issues and updates on this job will show up here."
              icon={HistoryIcon}
              title="No activity yet"
            />
          )}
        </SectionCard>
      </div>
    </div>
  );
}

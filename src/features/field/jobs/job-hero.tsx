import { isSameDay } from "date-fns";
import { CalendarCheckIcon } from "lucide-react";
import type { CSSProperties, ReactElement } from "react";
// From its file: the kit's index would load recharts into the technician app for one ring.
import { ProgressRing } from "@/components/charts/progress-ring";
import { JOB_STATUS, TONE_COLOR } from "@/data/labels";
import { MapPreview } from "@/components/shared/map-preview";
import { ModuleBadge } from "@/components/shared/module-badge";
import { PersonAvatar } from "@/components/shared/person";
import { AppointmentStatusBadge, JobStatusBadge, PriorityBadge } from "@/components/shared/status-badge";
import { LIVE_STATUSES, OPEN_STATUSES } from "@/features/field/lib/appointments";
import { firstName, plural, shortDate, timeRange } from "@/lib/format";
import { useCurrentCompany, useEnabledModules, useFieldMember } from "@/store";
import type { Appointment, Customer, Job } from "@/types";
import { HandOffTiles } from "./hand-off-tiles";
import type { JobPlan } from "./job-model";

/** "Dec 1 – Dec 4", or one day. */
function dateSpan(job: Job): string {
  if (job.completedAt) return `Completed ${shortDate(job.completedAt)}`;
  const start = new Date(job.scheduledStart);
  const end = new Date(job.scheduledEnd);
  return isSameDay(start, end) ? shortDate(start) : `${shortDate(start)} – ${shortDate(end)}`;
}

function StageLine({ job, plan }: { job: Job; plan: JobPlan }): ReactElement {
  const done = job.status === "completed" || job.status === "invoiced";
  const current = plan.current;
  const total = plan.stages.length;
  return (
    <div className="flex items-center gap-3.5">
      <ProgressRing color={TONE_COLOR[JOB_STATUS[job.status].tone]} size={56} strokeWidth={5} value={plan.progress}>
        <span className="nums font-semibold text-[13px] tracking-tight">{plan.progress}%</span>
      </ProgressRing>
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="text-pretty font-medium text-[15px] leading-5">
          {current ? (
            <>
              <span className="nums text-muted-foreground">
                Stage {current.step} of {total} ·{" "}
              </span>
              {current.stage.name}
            </>
          ) : done ? (
            "Every stage done"
          ) : total > 0 ? (
            "All tasks ticked — ready to complete"
          ) : (
            "No workflow for this job"
          )}
        </p>
        <p className="nums mt-0.5 text-[13px] text-muted-foreground leading-5">
          {plan.totalTasks > 0
            ? `${plan.doneTasks} of ${plural(plan.totalTasks, "task")} done`
            : "Progress is tracked by the office"}
        </p>
      </div>
    </div>
  );
}

/** Today's crew-day for this job: a live brand dot while it is still ahead or under way. */
function TodayWindow({ stop }: { stop: Appointment }): ReactElement {
  const live = LIVE_STATUSES.has(stop.status);
  const ahead = OPEN_STATUSES.has(stop.status);
  return (
    <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      {ahead ? (
        <span aria-hidden="true" className="relative inline-flex size-2 shrink-0">
          {live && <span className="absolute inset-0 rounded-full bg-brand/40 motion-safe:animate-ping" />}
          <span className="relative inline-flex size-2 rounded-full bg-brand" />
        </span>
      ) : (
        <CalendarCheckIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      )}
      <span className="nums">
        <span className="font-medium">Today</span>
        <span className="text-muted-foreground"> · {timeRange(stop.start, stop.end)}</span>
      </span>
      {stop.status !== "scheduled" && <AppointmentStatusBadge status={stop.status} />}
    </p>
  );
}

export interface JobHeroProps {
  job: Job;
  plan: JobPlan;
  customer: Customer | undefined;
  todayStop: Appointment | undefined;
}

/** What the job is, where it stands, and who and where the customer is — with Navigate / Call / Text. */
export function JobHero({ job, plan, customer, todayStop }: JobHeroProps): ReactElement {
  const company = useCurrentCompany();
  const member = useFieldMember();
  // A one-trade company's every job is that trade: the badge would say nothing.
  const showModule = useEnabledModules().length > 1;
  const smsBody = customer
    ? `Hi ${firstName(customer.name)}, it's ${firstName(member.name)} from ${company.name}.`
    : undefined;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex animate-enter flex-col gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <JobStatusBadge status={job.status} />
          {showModule && <ModuleBadge moduleId={job.moduleId} />}
          {job.priority === "high" && <PriorityBadge priority={job.priority} />}
        </div>
        <h2 className="text-balance font-semibold text-[1.375rem] leading-7 tracking-tight">{job.title}</h2>
        <p className="nums text-muted-foreground text-sm leading-5">
          {job.serviceCategory} · {dateSpan(job)}
        </p>
        {todayStop && <TodayWindow stop={todayStop} />}
      </div>

      <StageLine job={job} plan={plan} />

      <div
        className="flex animate-enter flex-col gap-3 rounded-2xl border bg-card p-4 text-card-foreground shadow-xs/5"
        style={{ "--i": 1 } as CSSProperties}
      >
        <div className="flex min-w-0 items-center gap-3">
          {customer && <PersonAvatar hue={customer.hue} initials={customer.initials} name={customer.name} size="lg" />}
          <div className="flex min-w-0 flex-1 flex-col">
            <p className="truncate font-semibold text-base leading-6">{customer?.name ?? "Customer"}</p>
            <p className="nums truncate text-muted-foreground text-sm leading-5">
              {customer?.phone || "No phone on file"}
            </p>
          </div>
        </div>
        <MapPreview
          className="aspect-auto h-32"
          label={job.address.line1}
          sublabel={`${job.address.city}, ${job.address.state} ${job.address.zip}`}
        />
        {customer?.property && (
          <p className="text-pretty text-muted-foreground text-sm leading-5">{customer.property}</p>
        )}
        <HandOffTiles address={job.address} phone={customer?.phone} smsBody={smsBody} />
      </div>
    </div>
  );
}

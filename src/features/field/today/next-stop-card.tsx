import { ChevronRightIcon, CircleCheckIcon, NavigationIcon, PlayIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { MapPreview } from "@/components/shared/map-preview";
import { ModuleBadge } from "@/components/shared/module-badge";
import { ToneBadge } from "@/components/shared/status-badge";
import { useFieldActions } from "@/components/shell/field-screen";
import { Button } from "@/components/ui/button";
import { APPOINTMENT_STATUS, APPOINTMENT_TYPE } from "@/data/labels";
import { HandOffTiles } from "@/features/field/jobs/hand-off-tiles";
import { APPOINTMENT_KIND_ICON } from "@/features/field/lib/appointment-kind";
import {
  hasLaterCrewDay,
  isCrewDay,
  LIVE_STATUSES,
  nextStep,
  type StopStep,
  stopPath,
  stopTiming,
} from "@/features/field/lib/appointments";
import { firstName, time, timeRange } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useCurrentCompany, useEnabledModules, useFieldMember, useLookups, useWorkspaceSlice } from "@/store";
import type { Appointment, JobStatus } from "@/types";

/** Big buttons in the card ignore the desktop `sm:` sizes — inside the phone frame they are still thumb-sized. */
const BIG = "h-12 w-full text-base sm:h-12 sm:text-base [&_svg:not([class*='size-'])]:size-5 sm:[&_svg:not([class*='size-'])]:size-5";

/**
 * The button that moves a stop along its lifecycle — "On my way", "Start",
 * then "Complete" (a link to the visit or job), or "Finish for today" on a
 * crew day with more of the job still to come. Renders nothing once the stop
 * is closed. Moving the stop also moves the technician's own status, so
 * dispatch's board follows without a second tap.
 *
 * @example
 * <FieldActionBar><StopStepButton stop={appointment} /></FieldActionBar>
 */
export function StopStepButton({ stop, className }: { stop: Appointment; className?: string }): ReactElement | null {
  const appointments = useWorkspaceSlice("appointments");
  const job = useLookups().job(stop.jobId);
  const step = nextStep(stop, { laterCrewDay: hasLaterCrewDay(appointments, stop, job) });
  return step ? <StepButton className={className} jobStatus={job?.status} step={step} stop={stop} /> : null;
}

function StepButton({
  stop,
  step,
  jobStatus,
  className,
}: {
  stop: Appointment;
  step: StopStep;
  jobStatus: JobStatus | undefined;
  className?: string;
}): ReactElement {
  const actions = useFieldActions();
  const member = useFieldMember();

  if (step.kind === "complete") {
    return (
      <Button className={cn(BIG, className)} render={<Link to={step.to} />}>
        <CircleCheckIcon aria-hidden="true" />
        {step.label}
      </Button>
    );
  }
  if (step.kind === "finish") {
    return (
      <Button
        className={cn(BIG, className)}
        onClick={() => {
          // The day's work is done; the job carries on with its next crew day.
          actions.setAppointmentStatus(stop.id, "completed");
          if (member.status === "en_route" || member.status === "on_job") actions.updateMember(member.id, { status: "available" });
        }}
      >
        <CircleCheckIcon aria-hidden="true" />
        {step.label}
      </Button>
    );
  }
  return (
    <Button
      className={cn(BIG, className)}
      onClick={() => {
        actions.setAppointmentStatus(stop.id, step.status);
        // Starting the first crew day starts the job, so the office board and the job screen agree.
        if (step.status === "in_progress" && isCrewDay(stop) && jobStatus === "scheduled") {
          actions.setJobStatus(stop.jobId, "in_progress");
        }
        if (member.status !== step.memberStatus) actions.updateMember(member.id, { status: step.memberStatus });
      }}
    >
      {step.status === "en_route" ? <NavigationIcon aria-hidden="true" /> : <PlayIcon aria-hidden="true" />}
      {step.label}
    </Button>
  );
}

/** A drafted text for the Text tile: "Hi Dana, it's Marcus from Summit Home Services. I'm on my way now." */
function draftText(stop: Appointment, customerName: string, techName: string, companyName: string): string {
  const hello = `Hi ${firstName(customerName)}, it's ${firstName(techName)} from ${companyName}.`;
  if (stop.status === "en_route") return `${hello} I'm on my way now.`;
  if (stop.status === "in_progress") return hello;
  return `${hello} Just confirming I'll see you at ${time(stop.start)} today.`;
}

/**
 * The hero of Today: where to be next, how long until then, one tap to
 * navigate, call or text, and the button that moves the stop along.
 */
export function NextStopCard({ stop, now }: { stop: Appointment; now: number }): ReactElement {
  const lookups = useLookups();
  const company = useCurrentCompany();
  const member = useFieldMember();
  const customer = lookups.customer(stop.customerId);
  const timing = stopTiming(stop, now);
  const KindIcon = APPOINTMENT_KIND_ICON[stop.type];
  const live = LIVE_STATUSES.has(stop.status);
  // A one-trade company's every stop is that trade: the badge would say nothing.
  const showModule = useEnabledModules().length > 1;

  return (
    <section
      aria-label="Next stop"
      className="animate-enter overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-xs/5"
    >
      <Link
        className="group/hero block px-4 pt-4 pb-3 outline-none transition-colors duration-150 ease-(--ease-out-quint) hover:bg-accent/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:bg-accent/50"
        to={stopPath(stop)}
      >
        <div className="flex min-h-6 items-center gap-2">
          <span className="shrink-0 font-medium text-[13px] text-muted-foreground">
            {live ? APPOINTMENT_STATUS[stop.status].label : "Next stop"}
          </span>
          {timing &&
            (timing.late ? (
              <ToneBadge className="nums" tone="warning">
                {timing.label}
              </ToneBadge>
            ) : (
              <span className="nums inline-flex min-w-0 items-center gap-1.5 font-semibold text-[13px] text-brand">
                <span aria-hidden="true" className="relative inline-flex size-2 shrink-0">
                  {live && <span className="absolute inset-0 rounded-full bg-brand/40 motion-safe:animate-ping" />}
                  <span className="relative inline-flex size-2 rounded-full bg-brand" />
                </span>
                <span className="truncate">{timing.label}</span>
              </span>
            ))}
          {showModule && <ModuleBadge className="ms-auto shrink-0" moduleId={stop.moduleId} />}
        </div>

        <p className="nums mt-2 font-semibold text-[1.625rem] leading-8 tracking-tight">
          {timeRange(stop.start, stop.end)}
        </p>
        <div className="mt-1 flex items-center gap-2">
          <h2 className="min-w-0 flex-1 truncate font-semibold text-lg leading-6">
            {customer?.name ?? stop.title}
          </h2>
          <ChevronRightIcon
            aria-hidden="true"
            className="size-5 shrink-0 text-muted-foreground/64 transition-transform duration-150 ease-(--ease-out-quint) group-hover/hero:translate-x-0.5"
          />
        </div>
        <p className="mt-0.5 flex min-w-0 gap-1.5 text-[15px] text-muted-foreground leading-6">
          <KindIcon aria-hidden="true" className="mt-1 size-4 shrink-0" />
          <span className="line-clamp-2 text-balance">
            {/* A no-break space keeps a title's dash at the end of a line, never opening the next one. */}
            {APPOINTMENT_TYPE[stop.type].label} · {stop.title.replaceAll(" — ", " — ")}
          </span>
        </p>
      </Link>

      <div className="flex flex-col gap-3 px-4 pb-4">
        <MapPreview
          className="aspect-auto h-32"
          label={stop.address.line1}
          sublabel={`${stop.address.city}, ${stop.address.state} ${stop.address.zip}`}
        />

        {stop.notes && (
          <p className="line-clamp-3 text-pretty text-sm text-muted-foreground leading-5">
            <span className="font-medium text-foreground">From dispatch · </span>
            {stop.notes}
          </p>
        )}

        <HandOffTiles
          address={stop.address}
          phone={customer?.phone}
          smsBody={draftText(stop, customer?.name ?? "", member.name, company.name)}
        />

        <StopStepButton stop={stop} />
      </div>
    </section>
  );
}

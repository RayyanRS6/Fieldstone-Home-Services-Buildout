import {
  CameraIcon,
  CheckIcon,
  ChevronRightIcon,
  CircleIcon,
  ClipboardListIcon,
  MessageSquareTextIcon,
  NavigationIcon,
  PhoneIcon,
  UserRoundIcon,
} from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { DateTimeRangeField } from "@/components/shared/date-fields";
import { DetailItem, DetailList } from "@/components/shared/detail-list";
import { FormField } from "@/components/shared/form-field";
import { GhlChip, SyncedHint } from "@/components/shared/ghl";
import { MapPreview } from "@/components/shared/map-preview";
import { ModuleBadge } from "@/components/shared/module-badge";
import { PersonCell } from "@/components/shared/person";
import { MemberMultiPicker } from "@/components/shared/pickers";
import { AppointmentStatusBadge, JobStatusBadge, StageBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { APPOINTMENT_TYPE } from "@/data/labels";
import { APPOINTMENT_KIND_ICON } from "@/features/field/lib/appointment-kind";
import { directionsHref, telHref } from "@/features/field/lib/links";
import { dateTime, number, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useEnabledModules, useLookups } from "@/store";
import type { Appointment } from "@/types";
import { ClashNote } from "./clash-note";
import { IconButton } from "./icon-button";
import { isLocked } from "./selectors";

/** Unsaved changes to the fields the office can edit; everything else reads straight from the store. */
export interface AppointmentEdits {
  start?: Date;
  end?: Date;
  assigneeIds?: string[];
  notes?: string;
}

/** The roles that go out on calls. */
const FIELD_ROLES = ["technician", "sales", "owner"] as const;

function Section({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }): ReactElement {
  return (
    <section className={cn("flex flex-col gap-3", className)}>
      <div className="flex min-h-5 items-center justify-between gap-3">
        <h3 className="font-semibold text-sm">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

export interface AppointmentDetailsProps {
  appointment: Appointment;
  edits: AppointmentEdits;
  onEdit: (edits: AppointmentEdits) => void;
  /** Other bookings of the assignees in the edited window. */
  clashes: readonly Appointment[];
  /** When this appointment last reached GoHighLevel; undefined = not yet. */
  syncedAt: string | undefined;
  /** Everyone was removed: the edit cannot be saved like this. */
  unassigned: boolean;
}

/** The body of the appointment sheet, section by section. */
export function AppointmentDetails({
  appointment,
  edits,
  onEdit,
  clashes,
  syncedAt,
  unassigned,
}: AppointmentDetailsProps): ReactElement {
  const lookups = useLookups();
  const modules = useEnabledModules();
  const customer = lookups.customer(appointment.customerId);
  const lead = lookups.lead(appointment.leadId);
  const job = lookups.job(appointment.jobId);
  const locked = isLocked(appointment);
  const start = edits.start ?? new Date(appointment.start);
  const end = edits.end ?? new Date(appointment.end);
  const assigneeIds = edits.assigneeIds ?? appointment.assigneeIds;
  const notes = edits.notes ?? appointment.notes;
  const crew = appointment.assigneeIds.flatMap((id) => lookups.member(id) ?? []);
  const Icon = APPOINTMENT_KIND_ICON[appointment.type];
  const done = appointment.checklist.filter((item) => item.done).length;
  const total = appointment.checklist.length;
  const { outcome } = appointment;

  return (
    <>
      {/* Where focus lands on open: the top of the record, not its first editable field. */}
      <div className="flex flex-wrap items-center gap-2 outline-none" data-autofocus="" tabIndex={-1}>
        <span className="inline-flex items-center gap-1.5 font-medium text-sm">
          <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
          {APPOINTMENT_TYPE[appointment.type].label}
        </span>
        <AppointmentStatusBadge status={appointment.status} />
        {modules.length > 1 && <ModuleBadge moduleId={appointment.moduleId} withIcon />}
      </div>

      {/* A finished or dropped appointment keeps its time: the sheet's description already says when. */}
      {!locked && (
        <div className="flex flex-col gap-3">
          <FormField label="When">
            <DateTimeRangeField
              end={end}
              onChange={(range) => onEdit({ ...edits, start: range.start, end: range.end })}
              start={start}
            />
          </FormField>
          <ClashNote clashes={clashes} memberIds={assigneeIds} />
        </div>
      )}

      <Section title="Customer">
        <div className="flex items-center gap-3">
          {customer ? (
            <Link
              className="group -m-1.5 flex min-w-0 flex-1 items-center rounded-lg p-1.5 outline-none transition-colors hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring"
              to={paths.app.customer(customer.id)}
            >
              <PersonCell {...customer} secondary={customer.phone} size="lg" />
              <ChevronRightIcon aria-hidden="true" className="ms-auto size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
            </Link>
          ) : (
            <span className="flex-1 text-muted-foreground text-sm">Customer record not found</span>
          )}
          {customer && (
            <div className="flex shrink-0 items-center gap-2">
              <IconButton href={telHref(customer.phone)} icon={PhoneIcon} label={`Call ${customer.name}`} />
              <IconButton icon={MessageSquareTextIcon} label="Message customer" to={paths.app.inboxFor(customer.id)} />
            </div>
          )}
        </div>
      </Section>

      <Section
        action={
          appointment.address.line1 ? (
            <Button
              className="-me-2"
              render={<a href={directionsHref(appointment.address)} rel="noreferrer" target="_blank" />}
              size="sm"
              variant="ghost"
            >
              <NavigationIcon aria-hidden="true" />
              Directions
            </Button>
          ) : undefined
        }
        title="Address"
      >
        <MapPreview
          className="aspect-auto h-36 rounded-xl"
          label={appointment.address.line1 || undefined}
          sublabel={`${appointment.address.city}, ${appointment.address.state} ${appointment.address.zip}`.trim()}
        />
      </Section>

      <div className="flex flex-col gap-3">
        {locked ? (
          <Section title={crew.length === 1 ? "Technician" : "Crew"}>
            {crew.length > 0 ? (
              <ul className="flex flex-col gap-2">
                {crew.map((member) => (
                  <li key={member.id}>
                    <PersonCell {...member} secondary={member.title} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground text-sm">No one was assigned</p>
            )}
          </Section>
        ) : (
          <FormField
            error={unassigned ? "Keep at least one person on it, or cancel the appointment" : undefined}
            hint="The first person leads; everyone sees it in the technician app."
            label="Assigned"
          >
            <MemberMultiPicker
              onChange={(next) => onEdit({ ...edits, assigneeIds: next })}
              roles={[...FIELD_ROLES]}
              skill={appointment.moduleId}
              value={assigneeIds}
            />
          </FormField>
        )}
      </div>

      {(lead || job) && (
        // Titled like the sections around it (and the job page's "Linked records"), so the label-value rows don't float.
        <Section title="Linked records">
          <DetailList>
            {lead && (
              <DetailItem label="Lead">
                <Link
                  className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-1 underline-offset-4 hover:underline"
                  to={paths.app.lead(lead.id)}
                >
                  <span className="min-w-0 max-w-full truncate">{lead.title}</span>
                  <StageBadge size="sm" stage={lead.stage} />
                </Link>
              </DetailItem>
            )}
            {job && (
              <DetailItem label="Job">
                <Link
                  className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-1 underline-offset-4 hover:underline"
                  to={paths.app.job(job.id)}
                >
                  <span className="shrink-0 font-mono text-xs">{job.number}</span>
                  <span className="min-w-0 max-w-full truncate">{job.title}</span>
                  <JobStatusBadge size="sm" status={job.status} />
                </Link>
              </DetailItem>
            )}
          </DetailList>
        </Section>
      )}

      <FormField hint="Gate codes, pets, parking — the crew sees these on the day." label="Dispatcher notes" optional>
        <Textarea
          onChange={(event) => onEdit({ ...edits, notes: event.target.value })}
          placeholder="Nothing noted yet"
          rows={3}
          value={notes}
        />
      </FormField>

      {total > 0 && (
        <Section
          action={
            <span className="nums text-muted-foreground text-xs">
              {number(done)} of {number(total)} done
            </span>
          }
          title="Checklist"
        >
          <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className={cn("h-full rounded-full transition-[width] duration-300", done === total ? "bg-success" : "bg-foreground/60")}
              style={{ width: `${(done / total) * 100}%` }}
            />
          </div>
          <ul className="flex flex-col gap-2">
            {appointment.checklist.map((item) => (
              <li className="flex items-start gap-2.5 text-sm" key={item.id}>
                {item.done ? (
                  <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-success/16 text-success-foreground">
                    <CheckIcon aria-hidden="true" className="size-3" strokeWidth={3} />
                  </span>
                ) : (
                  <CircleIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground/56" />
                )}
                <span className={cn(item.done && "text-muted-foreground")}>{item.label}</span>
                <span className="sr-only">{item.done ? "(done)" : "(open)"}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {appointment.status === "completed" && outcome && (
        <Section
          action={<span className="nums text-muted-foreground text-xs">Completed {dateTime(outcome.completedAt)}</span>}
          title="Visit outcome"
        >
          <p className="text-pretty text-sm leading-6">{outcome.summary}</p>
          {outcome.findings.length > 0 && (
            <ul className="flex flex-col gap-1.5">
              {outcome.findings.map((finding) => (
                <li className="flex gap-2.5 text-sm" key={finding}>
                  <ClipboardListIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <span className="text-pretty">{finding}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-col gap-2 rounded-xl bg-muted/60 p-3 text-sm">
            {outcome.recommendedNextStep && (
              <p className="text-pretty">
                <span className="font-medium">Next step: </span>
                {outcome.recommendedNextStep}
              </p>
            )}
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground text-xs">
              <span className="inline-flex items-center gap-1.5">
                <CameraIcon aria-hidden="true" className="size-3.5" />
                {outcome.photosCount > 0 ? plural(outcome.photosCount, "photo") : "No photos"}
              </span>
              {crew.length > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <UserRoundIcon aria-hidden="true" className="size-3.5" />
                  {crew.map((member) => member.name).join(", ")}
                </span>
              )}
            </p>
          </div>
        </Section>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t pt-4">
        <GhlChip>Calendar</GhlChip>
        <span className="truncate font-mono text-muted-foreground text-xs">{appointment.ghlAppointmentId}</span>
        <SyncedHint at={syncedAt} className="ms-auto" />
      </div>
    </>
  );
}

import { format } from "date-fns";
import { CalendarPlusIcon, ChevronRightIcon, FilePlus2Icon, FileTextIcon, MapPinIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { DetailItem, DetailList } from "@/components/shared/detail-list";
import { EmptyState } from "@/components/shared/empty-state";
import { AvatarStack } from "@/components/shared/person";
import { AppointmentStatusBadge, EstimateStatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { APPOINTMENT_TYPE } from "@/data/labels";
import { estimateTotals } from "@/lib/estimate";
import { dateTime, dayLabel, money, shortAddress, shortDate, timeRange } from "@/lib/format";
import { useLookups } from "@/store";
import type { Appointment, Estimate, Lead, TeamMember } from "@/types";

/** The lead's estimate: status, total and the way into the builder — or the way to start one. */
export function EstimateTab({ lead, estimate }: { lead: Lead; estimate: Estimate | undefined }): ReactElement {
  if (!estimate) {
    return (
      <EmptyState
        action={
          // Outline: the sheet's footer already holds the one primary action.
          <Button render={<Link to={paths.app.estimateFor({ leadId: lead.id })} />} size="sm" variant="outline">
            <FilePlus2Icon aria-hidden="true" />
            Create estimate
          </Button>
        }
        compact
        description="Start from a template or the price book. The customer can accept it online, and GoHighLevel follows up."
        icon={FileTextIcon}
        title="No estimate yet"
      />
    );
  }

  const totals = estimateTotals(estimate);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-4 rounded-xl border p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="font-mono text-muted-foreground text-xs">{estimate.number}</span>
            <span className="text-pretty font-medium text-sm">{estimate.title}</span>
          </div>
          <EstimateStatusBadge status={estimate.status} />
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-muted-foreground text-xs">
            {estimate.origin === "calculator" ? "Built by the customer in the price calculator" : "Total with tax"}
          </span>
          <span className="nums font-semibold text-xl tracking-tight">{money(totals.total)}</span>
        </div>
        <DetailList>
          {estimate.sentAt && <DetailItem label="Sent">{dateTime(estimate.sentAt)}</DetailItem>}
          {estimate.viewedAt && <DetailItem label="Viewed">{dateTime(estimate.viewedAt)}</DetailItem>}
          {estimate.decidedAt && (
            <DetailItem label={estimate.status === "accepted" ? "Accepted" : "Decided"}>{dateTime(estimate.decidedAt)}</DetailItem>
          )}
          <DetailItem label="Valid until">{shortDate(estimate.validUntil)}</DetailItem>
        </DetailList>
      </div>
      <Button className="self-start" render={<Link to={paths.app.estimate(estimate.id)} />} size="sm" variant="outline">
        Open estimate
        <ChevronRightIcon aria-hidden="true" className="-me-1 opacity-60" />
      </Button>
    </div>
  );
}

function VisitRow({ appointment, crew }: { appointment: Appointment; crew: TeamMember[] }): ReactElement {
  return (
    <li>
      <Link
        className="relative flex min-w-0 items-start gap-3 rounded-xl border p-3 outline-none transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring"
        to={paths.app.appointment(appointment.id)}
      >
        <span aria-hidden="true" className="flex w-12 shrink-0 flex-col items-center rounded-lg bg-muted py-1.5 text-center">
          <span className="font-medium text-[11px] text-muted-foreground uppercase leading-4">
            {format(appointment.start, "MMM")}
          </span>
          <span className="nums font-semibold text-base leading-5">{format(appointment.start, "d")}</span>
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex min-w-0 items-center justify-between gap-2">
            <span className="truncate font-medium text-sm">{APPOINTMENT_TYPE[appointment.type].label}</span>
            <AppointmentStatusBadge status={appointment.status} />
          </span>
          <span className="nums text-muted-foreground text-xs">
            {dayLabel(appointment.start)} · {timeRange(appointment.start, appointment.end)}
          </span>
          <span className="flex min-w-0 items-center gap-1 text-muted-foreground text-xs">
            <MapPinIcon aria-hidden="true" className="size-3 shrink-0" />
            <span className="truncate">{shortAddress(appointment.address)}</span>
          </span>
          {appointment.outcome?.summary && (
            <span className="text-pretty text-xs leading-4">{appointment.outcome.summary}</span>
          )}
        </span>
        {crew.length > 0 && <AvatarStack className="shrink-0" max={2} people={crew} size="sm" />}
      </Link>
    </li>
  );
}

/** Site visits and follow-ups booked for the lead, soonest first, with the way to book one. */
export function VisitsTab({ lead, appointments }: { lead: Lead; appointments: Appointment[] }): ReactElement {
  const lookups = useLookups();
  const schedule = (
    <Button
      render={<Link to={paths.app.appointmentNew({ type: "site_visit", leadId: lead.id })} />}
      size="sm"
      variant="outline"
    >
      <CalendarPlusIcon aria-hidden="true" />
      Schedule site visit
    </Button>
  );

  if (appointments.length === 0) {
    return (
      <EmptyState
        action={schedule}
        compact
        description="Book a visit to measure up and price the job. The customer gets a confirmation text from GoHighLevel."
        icon={CalendarPlusIcon}
        title="No visits booked"
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-2">
        {appointments.map((appointment) => (
          <VisitRow
            appointment={appointment}
            crew={appointment.assigneeIds.flatMap((id) => lookups.member(id) ?? [])}
            key={appointment.id}
          />
        ))}
      </ul>
      <div className="self-start">{schedule}</div>
    </div>
  );
}

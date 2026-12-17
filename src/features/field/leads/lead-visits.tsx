import { CalendarPlusIcon, ChevronRightIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { Link } from "react-router";
import { AppointmentStatusBadge } from "@/components/shared/status-badge";
import { FieldList, FieldSection } from "@/components/shell/field-screen";
import { Button } from "@/components/ui/button";
import { APPOINTMENT_KIND_ICON } from "@/features/field/lib/appointment-kind";
import { stopPath } from "@/features/field/lib/appointments";
import { dayLabel, timeRange } from "@/lib/format";
import { useWorkspaceSlice } from "@/store";
import type { Appointment, Customer, Lead } from "@/types";
import { isOpenLead } from "./lead-model";
import { ScheduleVisitSheet } from "./schedule-visit-sheet";

/** "Comfort consultation — Replace AC" reads "Comfort consultation" on the lead it belongs to. */
function shortTitle(visit: Appointment, leadTitle: string): string {
  const suffix = ` — ${leadTitle}`;
  return visit.title.endsWith(suffix) && visit.title.length > suffix.length
    ? visit.title.slice(0, -suffix.length)
    : visit.title;
}

function VisitRow({ visit, leadTitle }: { visit: Appointment; leadTitle: string }): ReactElement {
  const Icon = APPOINTMENT_KIND_ICON[visit.type];
  return (
    <li className="group/row">
      <Link
        className="flex w-full min-w-0 items-stretch gap-3 ps-4 text-left outline-none transition-colors duration-150 ease-(--ease-out-quint) hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:bg-accent/60"
        to={stopPath(visit)}
      >
        <span className="flex shrink-0 items-center text-muted-foreground">
          <Icon aria-hidden="true" className="size-5" />
        </span>
        <span className="flex min-h-16 min-w-0 flex-1 items-center gap-2 border-t py-2.5 pe-3 group-first/row:border-t-0">
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex min-w-0 items-center gap-2">
              <span className="min-w-0 flex-1 truncate font-medium text-base leading-6">
                {shortTitle(visit, leadTitle)}
              </span>
              <AppointmentStatusBadge className="shrink-0" status={visit.status} />
            </span>
            <span className="nums truncate text-muted-foreground text-sm leading-5">
              {dayLabel(visit.start)} · {timeRange(visit.start, visit.end)}
            </span>
          </span>
          <ChevronRightIcon aria-hidden="true" className="size-4.5 shrink-0 text-muted-foreground/64" />
        </span>
      </Link>
    </li>
  );
}

/** Visits booked for this lead, and a quick way to book one — assigned to the technician. */
export function LeadVisits({ lead, customer }: { lead: Lead; customer: Customer }): ReactElement {
  const appointments = useWorkspaceSlice("appointments");
  const [open, setOpen] = useState(false);
  const visits = useMemo(
    () => appointments.filter((a) => a.leadId === lead.id).toSorted((a, b) => b.start.localeCompare(a.start)),
    [appointments, lead.id],
  );
  const canBook = isOpenLead(lead);

  return (
    <FieldSection title="Visits">
      {visits.length > 0 ? (
        <FieldList>
          {visits.map((visit) => (
            <VisitRow key={visit.id} leadTitle={lead.title} visit={visit} />
          ))}
        </FieldList>
      ) : (
        <p className="rounded-2xl border border-dashed px-4 py-5 text-center text-pretty text-muted-foreground text-sm">
          No visits booked yet.
          {lead.stage === "new" || lead.stage === "contacted" ? " Book one and the lead moves to Site visit." : ""}
        </p>
      )}
      {canBook && (
        <Button className="h-12 w-full text-base sm:h-12 sm:text-base" onClick={() => setOpen(true)} variant="outline">
          <CalendarPlusIcon aria-hidden="true" />
          Schedule a site visit
        </Button>
      )}
      <ScheduleVisitSheet customer={customer} lead={lead} onOpenChange={setOpen} open={open} />
    </FieldSection>
  );
}

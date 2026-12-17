import { CalendarPlusIcon, CalendarX2Icon, ChevronDownIcon } from "lucide-react";
import { type ReactElement, useState } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { number, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Appointment, Customer } from "@/types";
import { callName } from "../selectors";
import { AppointmentRow } from "./appointment-row";
import { RecordList } from "./record-row";

/** Past visits shown before "Show all" — a long remodel can carry a crew day for every weekday. */
const PAST_LIMIT = 8;

export interface AppointmentsTabProps {
  customer: Customer;
  upcoming: Appointment[];
  past: Appointment[];
  showModule: boolean;
}

export function AppointmentsTab({ customer, upcoming, past, showModule }: AppointmentsTabProps): ReactElement {
  const [expanded, setExpanded] = useState(false);
  const schedule = paths.app.appointmentNew({ customerId: customer.id });
  const shownPast = expanded ? past : past.slice(0, PAST_LIMIT);
  const hidden = past.length - PAST_LIMIT;
  const completed = past.filter((appointment) => appointment.status === "completed").length;

  if (upcoming.length === 0 && past.length === 0) {
    return (
      <SectionCard title="Appointments">
        <EmptyState
          action={
            <Button render={<Link to={schedule} />} size="sm" variant="outline">
              <CalendarPlusIcon aria-hidden="true" />
              Schedule visit
            </Button>
          }
          compact
          description={`Site visits, crew days and maintenance calls for ${callName(customer)} show up here.`}
          icon={CalendarX2Icon}
          title="No appointments yet"
        />
      </SectionCard>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <SectionCard
        action={
          <Button
            className="-me-2 text-muted-foreground hover:text-foreground"
            render={<Link to={schedule} />}
            size="sm"
            variant="ghost"
          >
            <CalendarPlusIcon aria-hidden="true" />
            Schedule visit
          </Button>
        }
        description={upcoming.length > 0 ? `${plural(upcoming.length, "visit")} booked` : "Nothing booked"}
        flush={upcoming.length > 0}
        title="Upcoming"
      >
        {upcoming.length > 0 ? (
          <RecordList>
            {upcoming.map((appointment) => (
              <AppointmentRow appointment={appointment} key={appointment.id} showModule={showModule} />
            ))}
          </RecordList>
        ) : (
          <p className="text-muted-foreground text-sm">
            No visits on the calendar for {callName(customer)}. Book one and the crew gets it on their phones.
          </p>
        )}
      </SectionCard>
      {past.length > 0 && (
        <SectionCard
          description={`${plural(past.length, "visit")} · ${number(completed)} completed`}
          flush
          footer={
            hidden > 0 ? (
              <Button
                aria-expanded={expanded}
                className="-mx-2 -my-1 text-muted-foreground hover:text-foreground"
                onClick={() => setExpanded((open) => !open)}
                size="sm"
                variant="ghost"
              >
                {expanded ? "Show fewer" : `Show all ${number(past.length)}`}
                <ChevronDownIcon
                  aria-hidden="true"
                  className={cn("transition-transform duration-200 ease-(--ease-out-quint)", expanded && "rotate-180")}
                />
              </Button>
            ) : undefined
          }
          title="Past"
        >
          <RecordList>
            {shownPast.map((appointment) => (
              <AppointmentRow appointment={appointment} key={appointment.id} showModule={showModule} />
            ))}
          </RecordList>
        </SectionCard>
      )}
    </div>
  );
}

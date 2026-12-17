import { CalendarPlusIcon, CalendarX2Icon, ChevronDownIcon } from "lucide-react";
import { type ReactElement, useState } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { ActivityFeed, type ActivityFeedItem } from "@/components/shared/activity-feed";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { plural, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Appointment, Customer } from "@/types";
import { callName } from "../selectors";
import { AppointmentRow } from "./appointment-row";
import { RecordList } from "./record-row";

/** History shows this many events before "Show all". */
const HISTORY_LIMIT = 8;
/** "Up next" lists this many visits; the Appointments tab has the rest. */
const UP_NEXT_LIMIT = 3;

/**
 * The next visits, or — most customers between jobs — one quiet line, so the
 * history below stays in view instead of sitting under a tall empty block.
 */
function UpNextCard({
  customer,
  upcoming,
  showModule,
}: {
  customer: Customer;
  upcoming: Appointment[];
  showModule: boolean;
}): ReactElement {
  const shown = upcoming.slice(0, UP_NEXT_LIMIT);
  const more = upcoming.length - shown.length;
  return (
    <SectionCard
      action={
        <Button
          className="-me-2 text-muted-foreground hover:text-foreground"
          render={<Link to={paths.app.appointmentNew({ customerId: customer.id })} />}
          size="sm"
          variant="ghost"
        >
          <CalendarPlusIcon aria-hidden="true" />
          Schedule visit
        </Button>
      }
      description={
        upcoming.length > 0
          ? `${plural(upcoming.length, "visit")} booked${more > 0 ? ` · next ${UP_NEXT_LIMIT} shown` : ""}`
          : undefined
      }
      flush={upcoming.length > 0}
      title="Up next"
    >
      {upcoming.length > 0 ? (
        <RecordList>
          {shown.map((appointment) => (
            <AppointmentRow appointment={appointment} key={appointment.id} showModule={showModule} />
          ))}
        </RecordList>
      ) : (
        <p className="flex items-start gap-2.5 text-pretty text-muted-foreground text-sm">
          <CalendarX2Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 opacity-80" />
          Nothing on the schedule for {callName(customer)}. Book a visit and it shows up here, with who’s going.
        </p>
      )}
    </SectionCard>
  );
}

function HistoryCard({ customer, timeline }: { customer: Customer; timeline: ActivityFeedItem[] }): ReactElement {
  const [expanded, setExpanded] = useState(false);
  const hidden = timeline.length - HISTORY_LIMIT;
  return (
    <SectionCard
      contentClassName="flex flex-col gap-4"
      description={`${plural(timeline.length, "event")} since ${shortDate(customer.createdAt)}, newest first`}
      title="History"
    >
      <ActivityFeed items={timeline} limit={expanded ? undefined : HISTORY_LIMIT} />
      {hidden > 0 && (
        <Button
          aria-expanded={expanded}
          className="self-start text-muted-foreground hover:text-foreground"
          onClick={() => setExpanded((open) => !open)}
          size="sm"
          variant="ghost"
        >
          {expanded ? "Show less" : `Show ${plural(hidden, "earlier event")}`}
          <ChevronDownIcon
            aria-hidden="true"
            className={cn("transition-transform duration-200 ease-(--ease-out-quint)", expanded && "rotate-180")}
          />
        </Button>
      )}
    </SectionCard>
  );
}

export interface OverviewTabProps {
  customer: Customer;
  upcoming: Appointment[];
  timeline: ActivityFeedItem[];
  showModule: boolean;
}

/** What is booked next, then everything that happened with the customer. */
export function OverviewTab({ customer, upcoming, timeline, showModule }: OverviewTabProps): ReactElement {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <UpNextCard customer={customer} showModule={showModule} upcoming={upcoming} />
      <HistoryCard customer={customer} timeline={timeline} />
    </div>
  );
}

import {
  CalendarPlusIcon,
  ChevronRightIcon,
  FilePlus2Icon,
  type LucideIcon,
  PlusIcon,
} from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { Money } from "@/components/shared/money";
import { PersonAvatar } from "@/components/shared/person";
import { EstimateStatusBadge, JobStatusBadge, StageBadge } from "@/components/shared/status-badge";
import { useNow } from "@/components/shell/sync-clock";
import { Progress } from "@/components/ui/progress";
import { APPOINTMENT_TYPE } from "@/data/labels";
import { dateTime } from "@/lib/format";
import { estimateTotals } from "@/lib/estimate";
import { cn } from "@/lib/utils";
import { useLookups } from "@/store";
import type { Customer } from "@/types";
import { CustomerCard } from "./customer-card";
import { useCustomerContext } from "./use-customer-context";

export interface ContextPanelProps {
  customer: Customer;
  onNewLead: () => void;
  /** Side padding: a column beside the thread, or the body of a sheet / drawer (matching its header). */
  gutter?: "pane" | "sheet";
  className?: string;
}

const GUTTER = { pane: "px-4", sheet: "px-5 md:px-6" } as const;

/** The CRM at a glance beside a conversation: who, what is open, what is next. */
export function ContextPanel({ customer, onNewLead, gutter = "pane", className }: ContextPanelProps): ReactElement {
  const now = useNow(60_000);
  const lookups = useLookups();
  const { openLead, activeJob, nextAppointment, latestEstimate } = useCustomerContext(customer.id, now);
  const tech = lookups.member(nextAppointment?.assigneeIds[0]);
  const estimateTotal = latestEstimate ? estimateTotals(latestEstimate).total : 0;
  const x = GUTTER[gutter];

  return (
    <div className={cn("flex flex-col", className)} data-testid="inbox-context">
      <div className={cn("py-4", x)}>
        <CustomerCard customer={customer} />
      </div>

      <div className={cn("grid grid-cols-3 gap-2 pb-4", x)}>
        <QuickAction icon={CalendarPlusIcon} label="Schedule visit" to={paths.app.appointmentNew({ customerId: customer.id })} />
        <QuickAction icon={FilePlus2Icon} label="Create estimate" to={paths.app.estimateFor({ customerId: customer.id })} />
        <QuickAction icon={PlusIcon} label="New lead" onClick={onNewLead} />
      </div>

      <Section
        link={openLead ? { label: "Open lead", to: paths.app.lead(openLead.id) } : undefined}
        className={x}
        title="Open lead"
      >
        {openLead ? (
          <>
            <Line>
              <StageBadge size="sm" stage={openLead.stage} />
              <Money className="ms-auto font-medium text-sm" value={openLead.value} />
            </Line>
            <p className="text-pretty text-sm leading-5">{openLead.title}</p>
          </>
        ) : (
          <None>No open lead.</None>
        )}
      </Section>

      <Section
        className={x}
        link={activeJob ? { label: activeJob.number, to: paths.app.job(activeJob.id) } : undefined}
        title="Active job"
      >
        {activeJob ? (
          <>
            <Line>
              <JobStatusBadge size="sm" status={activeJob.status} />
              <span className="nums ms-auto text-muted-foreground text-xs">{activeJob.progress}% done</span>
            </Line>
            <p className="text-pretty text-sm leading-5">{activeJob.title}</p>
            <Progress aria-label={`${activeJob.title}: ${activeJob.progress}% done`} value={activeJob.progress} />
          </>
        ) : (
          <None>No job in progress.</None>
        )}
      </Section>

      <Section
        link={nextAppointment ? { label: "Open", to: paths.app.appointment(nextAppointment.id) } : undefined}
        className={x}
        title="Next appointment"
      >
        {nextAppointment ? (
          <>
            <p className="nums font-medium text-sm leading-5">{dateTime(nextAppointment.start)}</p>
            <p className="text-muted-foreground text-xs leading-4">
              {APPOINTMENT_TYPE[nextAppointment.type].label}
              <span aria-hidden="true"> · </span>
              {nextAppointment.title}
            </p>
            {tech && (
              <Line className="mt-1">
                <PersonAvatar hue={tech.hue} initials={tech.initials} name={tech.name} size="xs" />
                <span className="truncate text-xs">{tech.name}</span>
              </Line>
            )}
          </>
        ) : (
          <None>Nothing booked.</None>
        )}
      </Section>

      <Section
        link={latestEstimate ? { label: "Open", to: paths.app.estimate(latestEstimate.id) } : undefined}
        className={x}
        title="Latest estimate"
      >
        {latestEstimate ? (
          <>
            <Line>
              <span className="font-medium font-mono text-xs">{latestEstimate.number}</span>
              <EstimateStatusBadge size="sm" status={latestEstimate.status} />
              <Money className="ms-auto font-medium text-sm" value={estimateTotal} />
            </Line>
            <p className="text-pretty text-sm leading-5">{latestEstimate.title}</p>
          </>
        ) : (
          <None>No estimates yet.</None>
        )}
      </Section>
    </div>
  );
}

function Section({
  title,
  link,
  children,
  className,
}: {
  title: string;
  link?: { label: string; to: string };
  children: ReactNode;
  className?: string;
}): ReactElement {
  return (
    <section aria-label={title} className={cn("flex flex-col gap-2 border-t py-4", className)}>
      <div className="flex min-h-6 items-center justify-between gap-2">
        <h3 className="font-semibold text-xs leading-4 text-muted-foreground">{title}</h3>
        {link && (
          <Link
            className="group -me-1 inline-flex items-center gap-0.5 rounded-sm px-1 text-muted-foreground text-xs outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:relative pointer-coarse:after:absolute pointer-coarse:after:-inset-y-2.5 pointer-coarse:after:inset-x-0"
            to={link.to}
          >
            {link.label}
            <ChevronRightIcon
              aria-hidden="true"
              className="size-3.5 transition-transform duration-200 ease-(--ease-out-quint) group-hover:translate-x-0.5"
            />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

function Line({ children, className }: { children: ReactNode; className?: string }): ReactElement {
  return <div className={cn("flex min-w-0 items-center gap-2", className)}>{children}</div>;
}

function None({ children }: { children: ReactNode }): ReactElement {
  return <p className="text-muted-foreground text-sm">{children}</p>;
}

function QuickAction({
  icon: Icon,
  label,
  to,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  to?: string;
  onClick?: () => void;
}): ReactElement {
  const className =
    "flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-xl border bg-background px-1.5 py-2.5 text-center font-medium text-xs leading-4 outline-none transition-[background-color,scale] duration-150 ease-(--ease-out-quint) hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98] dark:bg-input/32 dark:hover:bg-accent";
  const content = (
    <>
      <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
      {label}
    </>
  );
  return to ? (
    <Link className={className} to={to}>
      {content}
    </Link>
  ) : (
    <button className={className} data-testid="inbox-new-lead" onClick={onClick} type="button">
      {content}
    </button>
  );
}

import { format } from "date-fns";
import { CalculatorIcon, ChevronRightIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { ModuleBadge } from "@/components/shared/module-badge";
import { FieldSection } from "@/components/shell/field-screen";
import { JOB_STATUS, LEAD_SOURCE } from "@/data/labels";
import { estimateTotals } from "@/lib/estimate";
import { money, plural, shortDate } from "@/lib/format";
import { useEnabledModules, useLookups } from "@/store";
import type { Appointment, Customer, Lead } from "@/types";

function AboutItem({ label, children }: { label: string; children: ReactNode }): ReactElement {
  return (
    <div className="flex flex-col gap-0.5 border-t px-4 py-3 first:border-t-0">
      <span className="text-[13px] text-muted-foreground leading-5">{label}</span>
      <div className="text-pretty text-[15px] leading-6">{children}</div>
    </div>
  );
}

/** Where the lead came from — spelled out, with the customer's own number, when they priced it online. */
function LeadSource({ lead }: { lead: Lead }): ReactElement {
  const lookups = useLookups();
  const estimate = lookups.estimate(lead.estimateId);
  if (lead.source !== "calculator") return <AboutItem label="Lead source">{LEAD_SOURCE[lead.source]}</AboutItem>;

  const total = estimate ? estimateTotals(estimate).total : lead.value;
  return (
    <AboutItem label="Lead source">
      <div className="mt-1 flex gap-3 rounded-xl bg-muted/72 p-3 dark:bg-muted/48">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-background text-foreground shadow-xs/5">
          <CalculatorIcon aria-hidden="true" className="size-4.5" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-baseline justify-between gap-3">
            <span className="font-medium">Built their own estimate online</span>
            <span className="nums shrink-0 font-semibold">{money(total)}</span>
          </span>
          <span className="text-[13px] text-muted-foreground leading-5">
            {estimate?.title ?? lead.title}
            {estimate && <span className="font-mono text-xs"> · {estimate.number}</span>}
          </span>
          <span className="mt-1.5 text-[13px] text-muted-foreground leading-5">
            They have seen this price — walk them through what changes it on site.
          </span>
        </div>
      </div>
    </AboutItem>
  );
}

/** A row that opens the lead or job the visit belongs to. */
function OpenRow({ to, children }: { to: string; children: ReactNode }): ReactElement {
  return (
    <Link
      className="flex min-h-12 items-center gap-3 border-t px-4 font-medium text-[15px] outline-none transition-colors duration-150 ease-(--ease-out-quint) hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:bg-accent/60"
      to={to}
    >
      <span className="min-w-0 flex-1">{children}</span>
      <ChevronRightIcon aria-hidden="true" className="-me-1 size-4.5 text-muted-foreground/64" />
    </Link>
  );
}

/**
 * Everything the office knows going in: the opportunity and its value (or,
 * for a follow-up, the job it is about), the dispatcher's notes, the
 * property, the customer's history and where the lead came from.
 */
export function VisitAbout({
  stop,
  customer,
}: {
  stop: Appointment;
  customer: Customer | undefined;
}): ReactElement | null {
  const lookups = useLookups();
  const showModule = useEnabledModules().length > 1;
  const lead = lookups.lead(stop.leadId);
  // A warranty callback or check-in is about a job the crew already did.
  const job = lead ? undefined : lookups.job(stop.jobId);
  const notes = stop.notes.trim();
  const property = customer?.property.trim();

  if (!lead && !job && !notes && !property && !customer) return null;

  return (
    <FieldSection title="About this visit">
      <div className="min-w-0 overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-xs/5">
        {lead && (
          <div className="flex flex-col gap-1 px-4 py-3.5">
            <div className="flex min-w-0 items-center gap-2 text-[13px] text-muted-foreground leading-5">
              {showModule && <ModuleBadge className="shrink-0" moduleId={lead.moduleId} />}
              <span className="truncate">{lead.serviceCategory}</span>
            </div>
            <p className="text-pretty font-medium text-base leading-6">{lead.title}</p>
            {lead.value > 0 && (
              <p className="text-[13px] text-muted-foreground leading-5">
                Estimated value <span className="nums font-medium text-foreground">{money(lead.value)}</span>
              </p>
            )}
          </div>
        )}
        {job && (
          <div className="flex flex-col gap-1 px-4 py-3.5">
            <div className="flex min-w-0 items-center gap-2 text-[13px] text-muted-foreground leading-5">
              {showModule && <ModuleBadge className="shrink-0" moduleId={job.moduleId} />}
              <span className="truncate">{job.serviceCategory}</span>
            </div>
            <p className="text-pretty font-medium text-base leading-6">{job.title}</p>
            <p className="nums text-[13px] text-muted-foreground leading-5">
              <span className="font-mono text-xs">{job.number}</span> · {JOB_STATUS[job.status].label}
              {job.completedAt && ` · finished ${shortDate(job.completedAt)}`}
            </p>
          </div>
        )}
        {notes && (
          <AboutItem label="From dispatch">
            <span className="whitespace-pre-line">{notes}</span>
          </AboutItem>
        )}
        {property && <AboutItem label="Property">{property}</AboutItem>}
        {customer && (
          <AboutItem label="Customer">
            {customer.jobsCount > 0
              ? `Customer since ${format(new Date(customer.createdAt), "MMM yyyy")} · ${plural(customer.jobsCount, "past job")}`
              : `New customer · first ${customer.type === "commercial" ? "visit to this business" : "visit"}`}
          </AboutItem>
        )}
        {lead && <LeadSource lead={lead} />}
        {lead && <OpenRow to={paths.field.lead(lead.id)}>Open lead</OpenRow>}
        {job && <OpenRow to={paths.field.job(job.id)}>Open job</OpenRow>}
      </div>
    </FieldSection>
  );
}

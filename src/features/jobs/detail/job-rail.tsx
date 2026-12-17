import { ChevronRightIcon, FileTextIcon, MailIcon, MessageSquareIcon, PhoneIcon, TargetIcon } from "lucide-react";
import { type ReactElement, useMemo } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { GhlChip, SyncedHint } from "@/components/shared/ghl";
import { MapPreview } from "@/components/shared/map-preview";
import { PersonCell } from "@/components/shared/person";
import { SectionCard } from "@/components/shared/section-card";
import { EstimateStatusBadge, StageBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { CardLink } from "@/features/dashboard/card-parts";
import { estimateTotals } from "@/lib/estimate";
import { money } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useCurrentCompany, useLookups, useSyncStatus, useWorkspaceSlice } from "@/store";
import type { Customer, Job } from "@/types";

const LINK_ROW =
  "group flex min-w-0 items-center gap-3 rounded-xl border p-3 outline-none transition-colors duration-150 hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring";

function CustomerCard({ customer }: { customer: Customer }): ReactElement {
  const since = new Date(customer.createdAt).getFullYear();
  const tel = `tel:${customer.phone.replace(/[^\d+]/g, "")}`;
  return (
    <SectionCard
      action={<CardLink to={paths.app.customer(customer.id)}>Open</CardLink>}
      contentClassName="flex flex-col gap-4"
      title="Customer"
    >
      <PersonCell
        hue={customer.hue}
        initials={customer.initials}
        name={customer.name}
        secondary={`${customer.type === "commercial" ? "Commercial" : "Residential"} · customer since ${since}`}
        size="lg"
      />
      <ul className="flex flex-col gap-2 text-sm">
        <li className="flex min-w-0 items-center gap-2.5">
          <PhoneIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <span className="nums truncate">{customer.phone}</span>
        </li>
        <li className="flex min-w-0 items-center gap-2.5">
          <MailIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <span className="truncate" title={customer.email}>
            {customer.email}
          </span>
        </li>
      </ul>
      <div className="grid grid-cols-3 gap-2">
        <Button render={<a href={tel} />} size="sm" variant="outline">
          <PhoneIcon aria-hidden="true" />
          Call
        </Button>
        <Button render={<Link to={paths.app.inboxFor(customer.id)} />} size="sm" variant="outline">
          <MessageSquareIcon aria-hidden="true" />
          Text
        </Button>
        <Button render={<a href={`mailto:${customer.email}`} />} size="sm" variant="outline">
          <MailIcon aria-hidden="true" />
          Email
        </Button>
      </div>
    </SectionCard>
  );
}

function SiteCard({ job, customer }: { job: Job; customer: Customer | undefined }): ReactElement {
  const { address } = job;
  return (
    <SectionCard contentClassName="flex flex-col gap-3" title="Job site">
      <MapPreview
        className="aspect-auto h-36"
        label={address.line1}
        sublabel={`${address.city}, ${address.state} ${address.zip}`}
      />
      {customer?.property && <p className="text-pretty text-muted-foreground text-xs leading-5">{customer.property}</p>}
    </SectionCard>
  );
}

function LinkedCard({ job }: { job: Job }): ReactElement {
  const lookups = useLookups();
  const estimate = lookups.estimate(job.estimateId);
  const lead = lookups.lead(job.leadId);
  const total = useMemo(() => (estimate ? estimateTotals(estimate).total : 0), [estimate]);

  return (
    <SectionCard contentClassName="flex flex-col gap-2" title="Linked records">
      {estimate ? (
        <Link className={LINK_ROW} to={paths.app.estimate(estimate.id)}>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <FileTextIcon aria-hidden="true" className="size-4" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="flex items-center gap-2">
              <span className="font-mono text-[13px]">{estimate.number}</span>
              <EstimateStatusBadge size="sm" status={estimate.status} />
            </span>
            <span className="truncate text-muted-foreground text-xs">
              {money(total)} · {estimate.title}
            </span>
          </span>
          <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground opacity-60" />
        </Link>
      ) : (
        <p className="text-muted-foreground text-sm">No estimate — this job was booked directly.</p>
      )}
      {lead && (
        <Link className={LINK_ROW} to={paths.app.lead(lead.id)}>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <TargetIcon aria-hidden="true" className="size-4" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate font-medium text-[13px]">Lead</span>
              <StageBadge size="sm" stage={lead.stage} />
            </span>
            <span className="truncate text-muted-foreground text-xs">{lead.title}</span>
          </span>
          <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground opacity-60" />
        </Link>
      )}
    </SectionCard>
  );
}

function GhlCard({ job }: { job: Job }): ReactElement {
  const company = useCurrentCompany();
  const status = useSyncStatus();
  const lookups = useLookups();
  const syncEvents = useWorkspaceSlice("syncEvents");
  const lastSync = useMemo(
    () => syncEvents.find((event) => event.status === "success" && event.summary.includes(job.number))?.at,
    [syncEvents, job.number],
  );
  const connected = status.state !== "pending" && status.state !== "disconnected";
  // The connection's last sync; while sync is paused or down, that is the cut.
  const lastSyncAt = company.ghl.lastSyncAt;
  // When the job came to be: its estimate's acceptance, else its first crew day.
  const since = lookups.estimate(job.estimateId)?.decidedAt ?? job.scheduledStart;
  // A job already there at the cut was in sync up to it; one that came after has not synced yet.
  const at = connected
    ? (lastSync ?? lastSyncAt)
    : (lastSync ?? (lastSyncAt && Date.parse(since) <= Date.parse(lastSyncAt) ? lastSyncAt : undefined));

  return (
    <SectionCard action={<GhlChip>Opportunity</GhlChip>} contentClassName="flex flex-col gap-2" title="GoHighLevel">
      <p className="truncate font-mono text-muted-foreground text-xs" title={job.ghlOpportunityId}>
        {job.ghlOpportunityId}
      </p>
      <p className="text-pretty text-muted-foreground text-xs leading-5">
        {status.paused
          ? "Sync is paused while the workspace is suspended. Status, notes and photos queue until it’s reactivated."
          : status.state === "pending"
            ? "GoHighLevel isn’t connected yet. Status, notes and photos queue until it is."
            : status.state === "disconnected"
              ? "The connection is down. Changes are saved and queued for GoHighLevel."
              : "Status, notes and photos on this job sync to its opportunity."}
      </p>
      <SyncedHint at={at} />
    </SectionCard>
  );
}

/** The side of the job page: who it is for, where, what it came from, and its GoHighLevel twin. */
export function JobRail({ job, className }: { job: Job; className?: string }): ReactElement {
  const lookups = useLookups();
  const customer = lookups.customer(job.customerId);
  return (
    <aside aria-label="Job details" className={cn("flex min-w-0 flex-col gap-4", className)}>
      {customer && <CustomerCard customer={customer} />}
      <SiteCard customer={customer} job={job} />
      <LinkedCard job={job} />
      <GhlCard job={job} />
    </aside>
  );
}

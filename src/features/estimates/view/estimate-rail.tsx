import { CalculatorIcon, ChevronRightIcon, MailIcon, MapPinIcon, PhoneIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { DetailItem, DetailList } from "@/components/shared/detail-list";
import { GhlChip, SyncedHint } from "@/components/shared/ghl";
import { PersonCell } from "@/components/shared/person";
import { SectionCard } from "@/components/shared/section-card";
import { JobStatusBadge, StageBadge } from "@/components/shared/status-badge";
import { CardLink } from "@/features/dashboard/card-parts";
import { estimateTotals } from "@/lib/estimate";
import { fullAddress } from "@/lib/format";
import { useSyncStatus } from "@/store";
import type { Customer, Estimate, Job, Lead, TeamMember } from "@/types";
import { isCustomLine } from "../lib/lines";
import { ProfitabilityCard } from "../parts/profitability";
import { StatusTimeline } from "./status-timeline";

/** A linked record: what it is and its state on the first line, its title with the row's full width below, and a way there. */
function LinkedRow({ label, to, title, badge }: { label: string; to: string; title: string; badge: ReactNode }): ReactElement {
  return (
    <Link
      className="group -mx-2 flex min-h-12 items-center gap-3 rounded-lg px-2 py-2 outline-none transition-colors duration-150 hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring"
      to={to}
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-2 text-muted-foreground text-xs leading-5">
          {label}
          {badge}
        </span>
        <span className="truncate font-medium text-sm leading-5">{title}</span>
      </span>
      <ChevronRightIcon
        aria-hidden="true"
        className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-(--ease-out-quint) group-hover:translate-x-0.5"
      />
    </Link>
  );
}

function CustomerCard({
  estimate,
  customer,
  lead,
  job,
}: {
  estimate: Estimate;
  customer: Customer | undefined;
  lead: Lead | undefined;
  job: Job | undefined;
}): ReactElement {
  const { lastSyncAt } = useSyncStatus();
  return (
    <SectionCard
      action={customer && <CardLink to={paths.app.customer(customer.id)}>Open</CardLink>}
      contentClassName="flex flex-col gap-4"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <GhlChip>Opportunity</GhlChip>
          <SyncedHint at={lastSyncAt} />
        </div>
      }
      title="Customer"
    >
      {customer ? (
        <>
          <PersonCell hue={customer.hue} initials={customer.initials} name={customer.name} secondary={customer.type === "commercial" ? "Business customer" : "Homeowner"} />
          <DetailList columns={2}>
            <DetailItem icon={PhoneIcon} label="Phone">
              <span className="nums">{customer.phone}</span>
            </DetailItem>
            {/* Long values get the whole row when the card is wide enough for two columns. */}
            {customer.email && (
              <DetailItem className="col-span-full" icon={MailIcon} label="Email">
                {customer.email}
              </DetailItem>
            )}
            <DetailItem className="col-span-full" icon={MapPinIcon} label="Job site">
              {fullAddress(customer.address)}
            </DetailItem>
          </DetailList>
        </>
      ) : (
        <p className="text-muted-foreground text-sm">This customer is no longer in the workspace.</p>
      )}
      {estimate.origin === "calculator" && (
        <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2.5 text-[13px] text-muted-foreground leading-5">
          <CalculatorIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          Built by the customer in the price calculator. Confirm the selections on the site visit.
        </p>
      )}
      {(lead || job) && (
        <div className="flex flex-col gap-1 border-t pt-3">
          {lead && <LinkedRow badge={<StageBadge stage={lead.stage} />} label="Lead" title={lead.title} to={paths.app.lead(lead.id)} />}
          {job && (
            <LinkedRow
              badge={<JobStatusBadge status={job.status} />}
              label="Job"
              title={`${job.number} · ${job.title}`}
              to={paths.app.job(job.id)}
            />
          )}
        </div>
      )}
    </SectionCard>
  );
}

export interface EstimateRailProps {
  estimate: Estimate;
  customer: Customer | undefined;
  lead: Lead | undefined;
  job: Job | undefined;
  creator: TeamMember | undefined;
}

export function EstimateRail({ estimate, customer, lead, job, creator }: EstimateRailProps): ReactElement {
  const totals = estimateTotals(estimate);
  return (
    <>
      <SectionCard title="Timeline">
        <StatusTimeline creator={creator} customer={customer} estimate={estimate} job={job} />
      </SectionCard>
      <CustomerCard customer={customer} estimate={estimate} job={job} lead={lead} />
      <ProfitabilityCard customLines={estimate.lineItems.filter(isCustomLine).length} totals={totals} />
    </>
  );
}

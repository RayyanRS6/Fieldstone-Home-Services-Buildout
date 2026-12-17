import { FilePlusIcon, FileTextIcon, PlusIcon, TargetIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { EmptyState } from "@/components/shared/empty-state";
import { Money } from "@/components/shared/money";
import { SectionCard } from "@/components/shared/section-card";
import { EstimateStatusBadge, StageBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { LEAD_SOURCE } from "@/data/labels";
import { money, number, plural, shortDate } from "@/lib/format";
import type { Customer, Estimate, Lead } from "@/types";
import { callName, isOpenLead } from "../selectors";
import { ModuleTitle } from "./appointment-row";
import { RecordList, RecordRow } from "./record-row";
import { estimateTotal } from "./records";

const HEADER_BUTTON = "-me-2 text-muted-foreground hover:text-foreground";

/** The date that matters for where an estimate stands. */
function estimateMoment(estimate: Estimate): string {
  switch (estimate.status) {
    case "draft":
      return `Draft started ${shortDate(estimate.createdAt)}`;
    case "sent":
      return estimate.sentAt ? `Sent ${shortDate(estimate.sentAt)}` : `Created ${shortDate(estimate.createdAt)}`;
    case "viewed":
      return estimate.viewedAt ? `Viewed ${shortDate(estimate.viewedAt)}` : `Sent ${shortDate(estimate.createdAt)}`;
    case "accepted":
      return estimate.decidedAt ? `Accepted ${shortDate(estimate.decidedAt)}` : "Accepted";
    case "declined":
      return estimate.decidedAt ? `Declined ${shortDate(estimate.decidedAt)}` : "Declined";
    case "expired":
      return `Expired ${shortDate(estimate.validUntil)}`;
  }
}

function LeadsCard({
  customer,
  leads,
  showModule,
  onNewLead,
}: {
  customer: Customer;
  leads: Lead[];
  showModule: boolean;
  onNewLead: () => void;
}): ReactElement {
  const open = leads.filter(isOpenLead);
  const inPlay = open.reduce((sum, lead) => sum + lead.value, 0);
  return (
    <SectionCard
      action={
        <Button className={HEADER_BUTTON} onClick={onNewLead} size="sm" variant="ghost">
          <PlusIcon aria-hidden="true" />
          New lead
        </Button>
      }
      description={
        leads.length === 0
          ? undefined
          : open.length > 0
            ? `${number(open.length)} open · ${money(inPlay)} in play`
            : `${plural(leads.length, "lead")}, none open`
      }
      flush={leads.length > 0}
      title="Leads"
    >
      {leads.length > 0 ? (
        <RecordList>
          {leads.map((lead) => (
            <RecordRow
              key={lead.id}
              meta={[lead.serviceCategory, LEAD_SOURCE[lead.source], `Created ${shortDate(lead.createdAt)}`].join(" · ")}
              title={
                <ModuleTitle moduleId={lead.moduleId} showModule={showModule}>
                  {lead.title}
                </ModuleTitle>
              }
              to={paths.app.lead(lead.id)}
              trailing={
                <>
                  <Money className="font-medium text-sm" value={lead.value} />
                  <StageBadge stage={lead.stage} />
                </>
              }
            />
          ))}
        </RecordList>
      ) : (
        <EmptyState
          action={
            <Button onClick={onNewLead} size="sm" variant="outline">
              <PlusIcon aria-hidden="true" />
              New lead
            </Button>
          }
          compact
          description={`When ${callName(customer)} asks about new work, start a lead — it lands in the pipeline and in GoHighLevel.`}
          icon={TargetIcon}
          title="No leads yet"
        />
      )}
    </SectionCard>
  );
}

function EstimatesCard({ customer, estimates }: { customer: Customer; estimates: Estimate[] }): ReactElement {
  const quoted = estimates.reduce((sum, estimate) => sum + estimateTotal(estimate), 0);
  const accepted = estimates.filter((estimate) => estimate.status === "accepted").length;
  const create = paths.app.estimateFor({ customerId: customer.id });
  return (
    <SectionCard
      action={
        <Button className={HEADER_BUTTON} render={<Link to={create} />} size="sm" variant="ghost">
          <FilePlusIcon aria-hidden="true" />
          Create estimate
        </Button>
      }
      description={
        estimates.length > 0
          ? `${plural(estimates.length, "estimate")} · ${money(quoted)} quoted${accepted > 0 ? ` · ${number(accepted)} accepted` : ""}`
          : undefined
      }
      flush={estimates.length > 0}
      title="Estimates"
    >
      {estimates.length > 0 ? (
        <RecordList>
          {estimates.map((estimate) => (
            <RecordRow
              key={estimate.id}
              meta={
                estimate.origin === "calculator"
                  ? `${estimateMoment(estimate)} · Price calculator`
                  : estimateMoment(estimate)
              }
              title={
                <>
                  <span className="me-2 font-mono font-normal text-muted-foreground text-xs">{estimate.number}</span>
                  {estimate.title}
                </>
              }
              to={paths.app.estimate(estimate.id)}
              trailing={
                <>
                  <Money className="font-medium text-sm" value={estimateTotal(estimate)} />
                  <EstimateStatusBadge status={estimate.status} />
                </>
              }
            />
          ))}
        </RecordList>
      ) : (
        <EmptyState
          action={
            <Button render={<Link to={create} />} size="sm" variant="outline">
              <FilePlusIcon aria-hidden="true" />
              Create estimate
            </Button>
          }
          compact
          description={`Price the work for ${callName(customer)} in the job estimator and send it from here.`}
          icon={FileTextIcon}
          title="No estimates yet"
        />
      )}
    </SectionCard>
  );
}

export interface LeadsTabProps {
  customer: Customer;
  leads: Lead[];
  estimates: Estimate[];
  showModule: boolean;
  onNewLead: () => void;
}

export function LeadsTab({ customer, leads, estimates, showModule, onNewLead }: LeadsTabProps): ReactElement {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <LeadsCard customer={customer} leads={leads} onNewLead={onNewLead} showModule={showModule} />
      <EstimatesCard customer={customer} estimates={estimates} />
    </div>
  );
}

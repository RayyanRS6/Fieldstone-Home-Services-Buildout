import type { ReactElement, ReactNode } from "react";
import { ModuleBadge } from "@/components/shared/module-badge";
import { PersonAvatar } from "@/components/shared/person";
import { EstimateStatusBadge, PriorityBadge } from "@/components/shared/status-badge";
import { FieldSection } from "@/components/shell/field-screen";
import { LEAD_SOURCE } from "@/data/labels";
import { estimateTotals, lineTotal } from "@/lib/estimate";
import { dateTime, daysAgo, money, plural, shortDate, time } from "@/lib/format";
import { useEnabledModules, useLookups } from "@/store";
import type { Estimate, Lead } from "@/types";

/** "Nov 22 · 11 days ago" · "Today, 9:14 AM" */
function createdLabel(at: string): string {
  const days = daysAgo(at);
  if (days <= 0) return dateTime(at);
  if (days === 1) return `Yesterday, ${time(at)}`;
  return `${shortDate(at)} · ${plural(days, "day")} ago`;
}

function Fact({ label, children }: { label: string; children: ReactNode }): ReactElement {
  return (
    <div className="flex min-h-9 items-center justify-between gap-4 text-sm">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="flex min-w-0 items-center justify-end gap-2 text-right">{children}</dd>
    </div>
  );
}

/** What the customer built in the price calculator — their selections and the total they were shown. */
function CalculatorQuote({ estimate }: { estimate: Estimate }): ReactElement {
  const { total } = estimateTotals(estimate);
  return (
    <div className="flex flex-col gap-2 border-t px-4 py-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-semibold text-sm">What they were quoted online</h3>
        <span className="shrink-0 font-mono text-muted-foreground text-xs">{estimate.number}</span>
      </div>
      <ul className="flex flex-col">
        {estimate.lineItems.map((line) => (
          <li className="flex items-start gap-3 border-t border-dashed py-2 first:border-t-0" key={line.id}>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-pretty text-sm leading-5">{line.name}</span>
              {line.description && (
                <span className="text-pretty text-[13px] text-muted-foreground leading-5">{line.description}</span>
              )}
            </span>
            <span className="nums shrink-0 text-sm leading-5">{money(lineTotal(line))}</span>
          </li>
        ))}
      </ul>
      <div className="flex items-baseline justify-between gap-3 border-t pt-3">
        <span className="font-medium text-sm">Total with tax</span>
        <span className="nums font-semibold text-base text-brand">{money(total)}</span>
      </div>
    </div>
  );
}

/** A quote the office wrote: number, status and total — enough to talk about it on site. */
function OfficeQuote({ estimate }: { estimate: Estimate }): ReactElement {
  const { total } = estimateTotals(estimate);
  return (
    <div className="flex items-center gap-3 border-t px-4 py-3.5">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium text-sm leading-5">
          Estimate <span className="font-mono">{estimate.number}</span>
        </span>
        <span className="truncate text-[13px] text-muted-foreground leading-5">
          {estimate.sentAt ? `Sent ${shortDate(estimate.sentAt)}` : `Drafted ${shortDate(estimate.createdAt)}`} ·{" "}
          <span className="nums">{money(total)}</span>
        </span>
      </div>
      <EstimateStatusBadge className="shrink-0" status={estimate.status} />
    </div>
  );
}

/** The opportunity: what the customer wants, what it's worth, where it came from and who owns it. */
export function LeadOpportunity({ lead }: { lead: Lead }): ReactElement {
  const lookups = useLookups();
  const owner = lookups.member(lead.ownerId);
  const estimate = lookups.estimate(lead.estimateId);
  // A one-trade company's every lead is that trade: the badge would say nothing.
  const showModule = useEnabledModules().length > 1;

  return (
    <FieldSection title="Opportunity">
      <div className="overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-xs/5">
        <div className="flex flex-col gap-1 px-4 pt-4 pb-3">
          <div className="flex min-w-0 items-start gap-3">
            <h3 className="min-w-0 flex-1 text-pretty font-semibold text-[17px] leading-6 tracking-tight">{lead.title}</h3>
            {lead.priority === "high" && <PriorityBadge className="mt-0.5 shrink-0" priority={lead.priority} />}
          </div>
          <p className="nums font-semibold text-2xl leading-8 tracking-tight">
            {lead.value > 0 ? money(lead.value) : <span className="text-muted-foreground">No value yet</span>}
          </p>
          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground text-sm">
            {showModule && <ModuleBadge moduleId={lead.moduleId} withIcon />}
            <span className="min-w-0">{lead.serviceCategory}</span>
          </div>
        </div>
        <dl className="flex flex-col border-t px-4 py-2">
          <Fact label="Source">{LEAD_SOURCE[lead.source]}</Fact>
          <Fact label="Owner">
            {owner ? (
              <>
                <PersonAvatar hue={owner.hue} initials={owner.initials} name={owner.name} size="xs" />
                <span className="truncate">{owner.name}</span>
              </>
            ) : (
              <span className="text-muted-foreground">Unassigned</span>
            )}
          </Fact>
          <Fact label="Created">
            <span className="nums">{createdLabel(lead.createdAt)}</span>
          </Fact>
        </dl>
        {estimate &&
          (estimate.origin === "calculator" ? <CalculatorQuote estimate={estimate} /> : <OfficeQuote estimate={estimate} />)}
      </div>
    </FieldSection>
  );
}

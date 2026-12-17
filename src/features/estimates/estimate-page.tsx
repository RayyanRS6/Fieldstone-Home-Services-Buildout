import { differenceInCalendarDays, parseISO } from "date-fns";
import { type ReactElement, type ReactNode, useMemo } from "react";
import { Link, useParams } from "react-router";
import { paths } from "@/app/paths";
import { Page, PageHeader } from "@/components/shared/page";
import { EstimateStatusBadge } from "@/components/shared/status-badge";
import { useCrumb } from "@/components/shell/crumbs";
import { useNow } from "@/components/shell/sync-clock";
import { estimateTotals } from "@/lib/estimate";
import { money, shortDate } from "@/lib/format";
import { useCurrentCompany, useLookups, useWorkspaceSlice } from "@/store";
import type { Estimate } from "@/types";
import { expiryLabel, EXPIRY_WARNING_DAYS } from "./lib/list";
import { ProposalCanvas, ProposalDocument } from "./proposal/proposal-document";
import { EstimateActions } from "./view/estimate-actions";
import { EstimateNotFound } from "./view/estimate-not-found";
import { EstimateRail } from "./view/estimate-rail";

/** Where the estimate stands, in a few words: "Valid until Jan 2" · "Accepted Dec 4". */
function standing(estimate: Estimate, now: number): ReactNode {
  switch (estimate.status) {
    case "draft":
      return `Started ${shortDate(estimate.createdAt)}`;
    case "accepted":
      return `Accepted ${shortDate(estimate.decidedAt ?? estimate.createdAt)}`;
    case "declined":
      return `Declined ${shortDate(estimate.decidedAt ?? estimate.createdAt)}`;
    case "expired":
      return `Expired ${shortDate(estimate.validUntil)}`;
    default: {
      const daysLeft = differenceInCalendarDays(parseISO(estimate.validUntil), now);
      return daysLeft >= 0 && daysLeft <= EXPIRY_WARNING_DAYS ? (
        <span className="font-medium text-warning-foreground">{expiryLabel(daysLeft)}</span>
      ) : (
        `Valid until ${shortDate(estimate.validUntil)}`
      );
    }
  }
}

export default function EstimatePage(): ReactElement {
  const { estimateId } = useParams();
  const jobs = useWorkspaceSlice("jobs");
  const lookups = useLookups();
  const company = useCurrentCompany();
  const estimate = lookups.estimate(estimateId);
  const job = useMemo(() => jobs.find((candidate) => candidate.estimateId === estimateId), [jobs, estimateId]);
  const now = useNow(60_000);
  useCrumb(estimate?.number);

  if (!estimate) return <EstimateNotFound />;

  const customer = lookups.customer(estimate.customerId);
  const lead = lookups.lead(estimate.leadId);
  const creator = lookups.member(estimate.createdById);
  const { total } = estimateTotals(estimate);

  return (
    // Printed, the page is the proposal alone: no header (back link, status actions) and no rail beside it.
    <Page className="print:p-0!">
      <PageHeader
        actions={<EstimateActions customer={customer} estimate={estimate} job={job} />}
        backTo={{ label: "Estimates", to: paths.app.estimates }}
        className="print:hidden"
        description={
          <>
            For{" "}
            {customer ? (
              <Link
                className="rounded-sm font-medium text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                to={paths.app.customer(customer.id)}
              >
                {customer.name}
              </Link>
            ) : (
              "a former customer"
            )}
            <span aria-hidden="true"> · </span>
            <span className="nums font-medium text-foreground">{money(total)}</span>
            <span aria-hidden="true"> · </span>
            {standing(estimate, now)}
          </>
        }
        eyebrow={<span className="font-mono">{estimate.number}</span>}
        title={
          <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
            {estimate.title}
            <EstimateStatusBadge className="font-medium" size="lg" status={estimate.status} />
          </span>
        }
      />
      <div className="@container min-w-0">
        <div className="grid min-w-0 gap-4 @4xl:grid-cols-[minmax(0,1fr)_20rem] @4xl:gap-6 @6xl:grid-cols-[minmax(0,1fr)_22rem] print:block">
          {/* First in the source: on phones the context sits above the document. */}
          <aside
            aria-label="Estimate details"
            className="flex min-w-0 flex-col gap-4 @4xl:col-start-2 @4xl:row-start-1 print:hidden"
          >
            <EstimateRail creator={creator} customer={customer} estimate={estimate} job={job} lead={lead} />
          </aside>
          <ProposalCanvas className="@4xl:col-start-1 @4xl:row-start-1 @4xl:self-start">
            <ProposalDocument
              company={company}
              proposal={{
                ...estimate,
                issuedAt: estimate.sentAt ?? estimate.createdAt,
                customer,
                preparedBy: estimate.origin === "manual" ? creator : undefined,
              }}
            />
          </ProposalCanvas>
        </div>
      </div>
    </Page>
  );
}

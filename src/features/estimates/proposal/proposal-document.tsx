/**
 * The estimate as the customer receives it: a sheet of paper on a soft
 * canvas. Built from theme tokens, so it is white paper in light mode and a
 * card-dark sheet in dark mode, and it prints without the canvas.
 */
import type { ReactElement, ReactNode } from "react";
import { CompanyAvatar } from "@/components/shared/company-avatar";
import { Badge } from "@/components/ui/badge";
import { estimateTotals } from "@/lib/estimate";
import { fullDate, percent } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Company, Customer, Estimate, EstimateStatus, TeamMember } from "@/types";
import { paperMoney } from "../lib/lines";
import { GroupedLines, OptionalAddOns, SelectionLines } from "./proposal-lines";

export interface ProposalData
  extends Pick<Estimate, "title" | "origin" | "lineItems" | "discount" | "taxRate" | "scope" | "terms" | "validUntil"> {
  /** Absent while the estimate has not been saved. */
  number?: string;
  status?: EstimateStatus;
  /** When it went out (or was started, for a draft). */
  issuedAt: string;
  decidedAt?: string;
  customer?: Customer;
  preparedBy?: TeamMember;
}

const LABEL = "font-medium text-muted-foreground text-xs";

function Block({ label, children, className }: { label: string; children: ReactNode; className?: string }): ReactElement {
  return (
    <section className={cn("flex min-w-0 flex-col gap-2", className)}>
      <h3 className={LABEL}>{label}</h3>
      {children}
    </section>
  );
}

function TotalRow({ label, value, className }: { label: ReactNode; value: string; className?: string }): ReactElement {
  return (
    <div className={cn("flex items-baseline justify-between gap-6", className)}>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="nums text-right">{value}</dd>
    </div>
  );
}

function Totals({ proposal }: { proposal: ProposalData }): ReactElement {
  const totals = estimateTotals(proposal);
  return (
    <dl className="ms-auto flex w-full max-w-xs flex-col gap-2 text-sm">
      <TotalRow label="Subtotal" value={paperMoney(totals.subtotal)} />
      {totals.discount > 0 && <TotalRow label="Discount" value={paperMoney(-totals.discount)} />}
      <TotalRow label={`Sales tax (${percent(proposal.taxRate, 2)})`} value={paperMoney(totals.tax)} />
      <div className="mt-1 flex items-baseline justify-between gap-6 border-t pt-3">
        <dt className="font-semibold">Total</dt>
        <dd className="nums text-right font-semibold text-2xl tracking-tight">{paperMoney(totals.total)}</dd>
      </div>
    </dl>
  );
}

/** Signature lines, or the customer's decision once there is one. */
function Acceptance({ proposal }: { proposal: ProposalData }): ReactElement {
  const name = proposal.customer?.name ?? "Customer";
  if (proposal.status === "accepted" && proposal.decidedAt) {
    return (
      <div className="flex flex-col gap-1 rounded-xl bg-success/8 px-4 py-3 text-sm dark:bg-success/16">
        <span className="font-medium text-success-foreground">Accepted by {name}</span>
        <span className="text-muted-foreground text-xs">On {fullDate(proposal.decidedAt)}</span>
      </div>
    );
  }
  if (proposal.status === "declined" && proposal.decidedAt) {
    return (
      <div className="flex flex-col gap-1 rounded-xl bg-muted px-4 py-3 text-sm">
        <span className="font-medium">Declined by {name}</span>
        <span className="text-muted-foreground text-xs">On {fullDate(proposal.decidedAt)}</span>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-6 pt-5">
      <div className="flex flex-col gap-1.5">
        <span aria-hidden="true" className="h-px bg-foreground/24" />
        <span className="text-muted-foreground text-xs">{name}</span>
      </div>
      <div className="flex w-40 flex-col gap-1.5">
        <span aria-hidden="true" className="h-px bg-foreground/24" />
        <span className="text-muted-foreground text-xs">Date</span>
      </div>
    </div>
  );
}

function validityNote(proposal: ProposalData): string {
  if (proposal.status === "expired") return `This estimate expired on ${fullDate(proposal.validUntil)}.`;
  if (proposal.status === "accepted" || proposal.status === "declined") {
    return `Pricing was valid until ${fullDate(proposal.validUntil)}.`;
  }
  return `Pricing is valid until ${fullDate(proposal.validUntil)}.`;
}

export interface ProposalDocumentProps {
  proposal: ProposalData;
  company: Company;
  className?: string;
}

export function ProposalDocument({ proposal, company, className }: ProposalDocumentProps): ReactElement {
  const { customer } = proposal;
  const selections = proposal.origin === "calculator";
  const hasRequired = proposal.lineItems.some((line) => !line.optional);

  return (
    <article
      aria-label={`Estimate ${proposal.number ?? "draft"} for ${customer?.name ?? "the customer"}`}
      className={cn(
        // The sheet sits beside a rail, in a sheet or alone on a phone: it lays itself out by its own width.
        "@container/paper mx-auto w-full max-w-[820px] overflow-hidden rounded-xl bg-card text-card-foreground shadow-[0_1px_2px_--theme(--color-black/6%),0_8px_24px_-8px_--theme(--color-black/12%)] ring-1 ring-foreground/6 print:max-w-none print:rounded-none print:shadow-none print:ring-0 dark:shadow-[0_8px_24px_-8px_--theme(--color-black/48%)]",
        className,
      )}
    >
      {/* The company's own colour, as a thin rule across the top of the sheet. */}
      <div aria-hidden="true" className="h-1" style={{ backgroundColor: company.brandColor }} />
      <div className="flex flex-col gap-8 px-5 py-7 @lg/paper:gap-10 @lg/paper:px-8 @lg/paper:py-9 @2xl/paper:px-10 @2xl/paper:py-10 @3xl/paper:px-12">
        <header className="flex flex-col gap-6 @lg/paper:flex-row @lg/paper:items-start @lg/paper:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <CompanyAvatar company={company} size="lg" />
            <div className="flex min-w-0 flex-col gap-0.5 text-xs">
              <span className="font-semibold text-base text-foreground leading-6 tracking-tight">{company.name}</span>
              <span className="text-pretty text-muted-foreground">{company.tagline}</span>
              {/* Each contact detail wraps as a whole, never mid-number. */}
              <span className="nums text-muted-foreground">
                <span className="whitespace-nowrap">{company.phone}</span> ·{" "}
                <span className="whitespace-nowrap">{company.email}</span>
              </span>
              <span className="text-muted-foreground">
                <span className="whitespace-nowrap">{company.website.replace(/^https?:\/\//, "")}</span> ·{" "}
                <span className="whitespace-nowrap">
                  {company.city}, {company.state}
                </span>
              </span>
            </div>
          </div>
          <div className="flex shrink-0 flex-col gap-1 @lg/paper:items-end @lg/paper:text-right">
            <div className="flex items-center gap-2">
              {(proposal.status === "draft" || proposal.number === undefined) && (
                <Badge className="print:hidden" variant="secondary">
                  Draft
                </Badge>
              )}
              <span className="font-semibold text-2xl tracking-tight">Estimate</span>
            </div>
            {proposal.number && <span className="font-mono text-muted-foreground text-sm">{proposal.number}</span>}
            <dl className="mt-2 grid grid-cols-[auto_auto] justify-start gap-x-4 gap-y-0.5 text-xs @lg/paper:justify-end">
              <dt className="text-muted-foreground">Issued</dt>
              <dd className="nums @lg/paper:text-right">{fullDate(proposal.issuedAt)}</dd>
              <dt className="text-muted-foreground">Valid until</dt>
              <dd className="nums @lg/paper:text-right">{fullDate(proposal.validUntil)}</dd>
            </dl>
          </div>
        </header>

        <div className="grid gap-6 border-t pt-6 @lg/paper:grid-cols-2 @lg/paper:gap-10">
          <Block label="Prepared for">
            {customer ? (
              <div className="flex flex-col gap-0.5 text-sm">
                <span className="font-medium">{customer.name}</span>
                <span className="text-muted-foreground">{customer.address.line1}</span>
                {customer.address.line2 && <span className="text-muted-foreground">{customer.address.line2}</span>}
                <span className="text-muted-foreground">
                  {customer.address.city}, {customer.address.state} {customer.address.zip}
                </span>
                <span className="nums mt-1 text-muted-foreground text-xs">
                  {[customer.phone, customer.email].filter(Boolean).map((detail, index) => (
                    <span key={detail}>
                      {index > 0 && " · "}
                      <span className="whitespace-nowrap">{detail}</span>
                    </span>
                  ))}
                </span>
              </div>
            ) : (
              <span className="text-muted-foreground text-sm">Choose a customer to address the estimate.</span>
            )}
          </Block>
          <Block label="Project">
            <div className="flex flex-col gap-0.5 text-sm">
              <span className="text-pretty font-medium">{proposal.title || "Untitled estimate"}</span>
              {proposal.preparedBy && (
                <span className="text-muted-foreground">Prepared by {proposal.preparedBy.name}</span>
              )}
              <span className="nums mt-1 text-muted-foreground text-xs">
                Questions? Call us at <span className="whitespace-nowrap">{company.phone}</span>
              </span>
            </div>
          </Block>
        </div>

        {proposal.scope.trim() !== "" && (
          <Block label="Scope of work">
            <p className="max-w-[68ch] whitespace-pre-line text-pretty text-sm leading-6">{proposal.scope}</p>
          </Block>
        )}

        {hasRequired ? (
          selections ? (
            <SelectionLines lines={proposal.lineItems} />
          ) : (
            <GroupedLines lines={proposal.lineItems} />
          )
        ) : (
          <p className="rounded-xl border border-dashed px-4 py-6 text-center text-muted-foreground text-sm">
            Line items appear here as you add them.
          </p>
        )}

        <Totals proposal={proposal} />

        <OptionalAddOns lines={proposal.lineItems} />

        <div className="grid gap-6 border-t pt-6 @lg/paper:grid-cols-2 @lg/paper:gap-10">
          <Block label="Terms">
            <p className="whitespace-pre-line text-pretty text-muted-foreground text-sm leading-6">
              {proposal.terms.trim() || "Payment is due on completion."}
            </p>
            <p className="text-pretty text-muted-foreground text-sm leading-6">{validityNote(proposal)}</p>
          </Block>
          <Block label="Acceptance">
            <p className="text-pretty text-muted-foreground text-sm leading-6">
              Signing below accepts the scope, pricing and terms of this estimate.
            </p>
            <Acceptance proposal={proposal} />
          </Block>
        </div>
      </div>
      <footer className="flex flex-col gap-1 border-t bg-muted/40 px-5 py-4 text-muted-foreground text-xs @lg/paper:flex-row @lg/paper:items-center @lg/paper:justify-between @lg/paper:px-8 @2xl/paper:px-10 @3xl/paper:px-12">
        <span>
          {company.name} · {company.phone}
        </span>
        <span>Thank you for considering us.</span>
      </footer>
    </article>
  );
}

/** The soft surface the sheet rests on. */
export function ProposalCanvas({ children, className }: { children: ReactNode; className?: string }): ReactElement {
  return (
    <div
      className={cn(
        "min-w-0 rounded-2xl bg-muted/60 p-3 sm:p-6 lg:p-8 print:bg-transparent print:p-0 dark:bg-muted/32",
        className,
      )}
    >
      {children}
    </div>
  );
}

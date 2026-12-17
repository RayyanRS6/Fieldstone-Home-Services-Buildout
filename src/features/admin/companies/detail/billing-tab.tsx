import { format, subMonths } from "date-fns";
import { CreditCardIcon, DownloadIcon, ReceiptIcon, RefreshCwIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { type DataTableColumn, DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ModuleIcon } from "@/components/shared/module-badge";
import { SectionCard } from "@/components/shared/section-card";
import { ToneBadge } from "@/components/shared/status-badge";
import { useNow } from "@/components/shell/sync-clock";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import type { Tone } from "@/data/labels";
import { MODULE_BY_ID } from "@/data/modules";
import { companyMrr, PLAN_BY_ID } from "@/data/plans";
import { SEED_COMPANIES } from "@/data/companies";
import { money, plural, shortDate } from "@/lib/format";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { usePlatformStore } from "@/store";
import type { Company } from "@/types";
import { latestInvoice } from "../audit";
import {
  type Invoice,
  type InvoiceStatus,
  invoicesFor,
  nextInvoiceDate,
  owesLatestInvoice,
  splitModules,
  trialDaysLeft,
  trialEndsLabel,
} from "../metrics";
import { ChangePlanDialog } from "./change-plan-dialog";

const INVOICE_STATUS: Record<InvoiceStatus, { label: string; tone: Tone }> = {
  paid: { label: "Paid", tone: "success" },
  past_due: { label: "Past due", tone: "error" },
  unpaid: { label: "Unpaid", tone: "error" },
};

const CARD_BRANDS = ["Visa", "Mastercard", "Amex"] as const;

interface Card {
  brand: string;
  last4: string;
  expires: string;
}

/**
 * A stable, made-up card on file for the seeded accounts. An account created in
 * the console has none yet: the wizard never asks for one, the owner adds it.
 */
function cardOnFile(company: Company): Card | undefined {
  if (!SEED_COMPANIES.some((seed) => seed.id === company.id)) return undefined;
  let hash = 0;
  for (const char of company.id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return {
    brand: CARD_BRANDS[hash % CARD_BRANDS.length],
    last4: String(1000 + (hash % 9000)),
    expires: `${String((hash % 12) + 1).padStart(2, "0")}/${28 + (hash % 3)}`,
  };
}

/** What a seeded company was billed (its seeded plan and modules), so history doesn't move when switches flip. */
function billedAmount(company: Company): number {
  const seed = SEED_COMPANIES.find((c) => c.id === company.id);
  return seed ? companyMrr(seed.plan, seed.modules) : companyMrr(company.plan, company.modules);
}

const INVOICE_COLUMNS: DataTableColumn<Invoice>[] = [
  {
    id: "date",
    header: "Date",
    cell: (invoice) => <span className="nums text-sm">{shortDate(invoice.date)}</span>,
  },
  {
    id: "number",
    header: "Invoice",
    cell: (invoice) => <span className="font-mono text-[13px]">{invoice.number}</span>,
  },
  {
    id: "amount",
    header: "Amount",
    cell: (invoice) => <span className="nums text-sm">{money(invoice.amount)}</span>,
    align: "right",
  },
  {
    id: "status",
    header: "Status",
    cell: (invoice) => (
      <ToneBadge dot tone={INVOICE_STATUS[invoice.status].tone}>
        {INVOICE_STATUS[invoice.status].label}
      </ToneBadge>
    ),
  },
  {
    id: "download",
    header: <span className="sr-only">Download</span>,
    cell: (invoice) => (
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              aria-label={`Download ${invoice.number}`}
              onClick={() => notify.info(`${invoice.number} is on its way`, "The PDF opens in a new tab once it's ready.")}
              size="icon-sm"
              variant="ghost"
            />
          }
        >
          <DownloadIcon />
        </TooltipTrigger>
        <TooltipPopup>Download PDF</TooltipPopup>
      </Tooltip>
    ),
    align: "right",
    className: "w-12",
  },
];

/** Plan, what the company pays and why, payment state and the last six invoices. */
export function BillingTab({ company }: { company: Company }): ReactElement {
  const [changing, setChanging] = useState(false);
  const now = useNow(60_000);
  const auditEvents = usePlatformStore((s) => s.auditEvents);
  const plan = PLAN_BY_ID[company.plan];
  const split = splitModules(company.plan, company.modules);
  const listPrice = companyMrr(company.plan, company.modules);
  const card = cardOnFile(company);
  // Invoices are dated from the audit log's billing entries, so this tab and the Activity tab agree.
  const latest = useMemo(() => latestInvoice(auditEvents, company.id), [auditEvents, company.id]);
  const invoices = useMemo(
    () => invoicesFor(company, billedAmount(company), latest, new Date(now)),
    [company, latest, now],
  );
  const next = nextInvoiceDate(company, new Date(now), latest);
  // A payment that failed because the card ran out ("… · card expired") leaves an expired card on file.
  const owed = invoices[0];
  const cardExpired =
    latest !== undefined &&
    owed !== undefined &&
    owesLatestInvoice(company) &&
    auditEvents.some(
      (event) =>
        event.companyId === company.id &&
        event.kind === "billing" &&
        /INV-(\d+)/.exec(event.target)?.[1] === String(latest.number) &&
        event.target.endsWith("card expired"),
    );
  const daysLeft = company.status === "trial" ? trialDaysLeft(company, new Date(now)) : undefined;

  const payment: { label: string; tone: Tone; detail: string } =
    company.status === "past_due"
      ? { label: "Past due", tone: "error", detail: `${money(invoices[0]?.amount ?? listPrice)} unpaid · card declined twice` }
      : company.status === "suspended"
        ? {
            label: "Paused",
            tone: "neutral",
            detail: owesLatestInvoice(company)
              ? "Suspended for an unpaid invoice — nothing is billed"
              : "Suspended — nothing is billed until it's reactivated",
          }
        : company.status === "trial"
          ? { label: "Trial", tone: "info", detail: daysLeft !== undefined ? trialEndsLabel(daysLeft) : "Free trial" }
          : company.status === "onboarding"
            ? { label: "Not billed yet", tone: "neutral", detail: "Billing starts when onboarding is done" }
            : { label: "Paid up", tone: "success", detail: "Every invoice is settled" };

  return (
    <div className="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-12">
      <SectionCard
        action={
          <Button className="-me-2" onClick={() => setChanging(true)} size="sm" variant="outline">
            Change plan
          </Button>
        }
        className="xl:col-span-7"
        contentClassName="flex flex-col gap-5"
        description={plan.description}
        title={`${plan.name} plan`}
      >
        {/* Two tiles a row on phones, the last one full width, so no label has to truncate. */}
        <div className="grid grid-cols-2 gap-3 *:rounded-xl *:border *:shadow-xs/5 sm:grid-cols-3">
          <Fact label="Plan price" value={`${money(plan.priceMonthly)}/mo`} />
          <Fact label="Seats" value={`${company.seatsUsed} of ${company.seatLimit}`} />
          <Fact className="max-sm:col-span-2" label="Industries included" value={String(plan.modulesIncluded)} />
        </div>
        <div className="flex flex-col">
          <h3 className="mb-2 font-medium text-muted-foreground text-xs">MRR breakdown</h3>
          <table className="w-full text-sm">
            <tbody className="divide-y">
              <tr>
                <td className="py-2">{plan.name} plan</td>
                <td className="py-2 text-muted-foreground text-xs">{plural(plan.seatsIncluded, "seat")}</td>
                <td className="nums py-2 text-end">{money(plan.priceMonthly)}</td>
              </tr>
              {company.modules.map((moduleId) => {
                const addOn = split.addOns.find((a) => a.moduleId === moduleId);
                return (
                  <tr key={moduleId}>
                    <td className="py-2">
                      <span className="flex items-center gap-2">
                        <ModuleIcon moduleId={moduleId} size="sm" />
                        {MODULE_BY_ID[moduleId].name}
                      </span>
                    </td>
                    <td className="py-2 text-muted-foreground text-xs">{addOn ? "Add-on" : "Included in plan"}</td>
                    <td className={cn("nums py-2 text-end", !addOn && "text-muted-foreground")}>
                      {addOn ? `+${money(addOn.price)}` : money(0)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t">
                <td className="pt-3 font-medium" colSpan={2}>
                  Monthly total
                  {company.status === "suspended" && (
                    <span className="ms-2 font-normal text-muted-foreground text-xs">billing paused</span>
                  )}
                </td>
                <td className="nums pt-3 text-end font-semibold text-base">{money(company.mrr)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </SectionCard>

      <SectionCard className="xl:col-span-5" contentClassName="flex flex-col gap-4" title="Payment">
        <div
          className={cn(
            "flex items-start gap-3 rounded-xl border p-3",
            payment.tone === "error" && "border-destructive/24 bg-destructive/4 dark:bg-destructive/8",
          )}
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <CreditCardIcon aria-hidden="true" className="size-4" />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            {card ? (
              <>
                <span className="text-sm">
                  {card.brand} ending {card.last4}
                </span>
                {cardExpired && owed ? (
                  <span className="nums text-destructive-foreground text-xs">
                    Expired {format(subMonths(owed.date, 1), "MM/yy")}
                  </span>
                ) : (
                  <span className="nums text-muted-foreground text-xs">Expires {card.expires}</span>
                )}
              </>
            ) : (
              <>
                <span className="text-sm">No card on file yet</span>
                <span className="text-muted-foreground text-xs">{company.ownerName} adds one before the first invoice</span>
              </>
            )}
          </div>
          <ToneBadge dot tone={payment.tone}>
            {payment.label}
          </ToneBadge>
        </div>
        <p className="text-muted-foreground text-sm">{payment.detail}</p>
        {next && company.status !== "past_due" && (
          <p className="nums text-sm">
            Next invoice <span className="font-medium">{shortDate(next)}</span> ·{" "}
            <span className="font-medium">{money(listPrice)}</span>
          </p>
        )}
        {company.status === "past_due" && card && (
          <Button
            className="self-start"
            onClick={() =>
              notify.info("Payment retry scheduled", `We'll charge the ${card.brand} ending ${card.last4} tonight and email ${company.ownerName} the result.`)
            }
            variant="outline"
          >
            <RefreshCwIcon aria-hidden="true" />
            Retry payment
          </Button>
        )}
      </SectionCard>

      <SectionCard className="xl:col-span-12" description="Most recent first" flush title="Invoices">
        <DataTable
          columns={INVOICE_COLUMNS}
          empty={
            <EmptyState
              compact
              description={
                company.status === "trial" && next
                  ? `The first invoice is issued when the trial ends on ${shortDate(next)}.`
                  : "The first invoice is issued once onboarding is done."
              }
              icon={ReceiptIcon}
              title="No invoices yet"
            />
          }
          getRowId={(invoice) => invoice.number}
          mobileCard={(invoice) => (
            <div className="flex items-center justify-between gap-3">
              <div className="flex flex-col">
                <span className="font-mono text-[13px]">{invoice.number}</span>
                <span className="nums text-muted-foreground text-xs">{shortDate(invoice.date)}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="nums text-sm">{money(invoice.amount)}</span>
                <ToneBadge dot tone={INVOICE_STATUS[invoice.status].tone}>
                  {INVOICE_STATUS[invoice.status].label}
                </ToneBadge>
              </div>
            </div>
          )}
          rows={invoices}
        />
      </SectionCard>

      <ChangePlanDialog company={company} onOpenChange={setChanging} open={changing} />
    </div>
  );
}

function Fact({ label, value, className }: { label: string; value: string; className?: string }): ReactElement {
  return (
    <div className={cn("flex flex-col gap-1 bg-card px-3 py-2.5", className)}>
      <span className="truncate text-muted-foreground text-xs">{label}</span>
      <span className="nums font-semibold text-base tracking-tight">{value}</span>
    </div>
  );
}

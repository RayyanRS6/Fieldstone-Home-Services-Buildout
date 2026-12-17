import { ChevronUpIcon, EyeIcon, SendIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { NumberTicker } from "@/components/shared/number-ticker";
import { PersonAvatar } from "@/components/shared/person";
import { ResponsiveSheet } from "@/components/shared/responsive-sheet";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LINE_ITEM_KIND } from "@/data/labels";
import type { EstimateTotals } from "@/lib/estimate";
import { percent, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Customer, EstimateLineItem } from "@/types";
import { isCustomLine, KIND_ORDER, optionalLines, optionalTotal, paperMoney as withCents } from "../lib/lines";
import { ProfitabilityInset } from "../parts/profitability";

export interface SummaryData {
  totals: EstimateTotals;
  lineItems: EstimateLineItem[];
  customer: Customer | undefined;
  taxRate: number;
}

function Row({ label, value, className }: { label: ReactNode; value: string; className?: string }): ReactElement {
  return (
    <div className={cn("flex items-baseline justify-between gap-4", className)}>
      <dt className="min-w-0 truncate text-muted-foreground">{label}</dt>
      <dd className="nums shrink-0 text-right">{value}</dd>
    </div>
  );
}

/** Subtotals by kind, discount, tax, the total, the add-ons outside it, and the internal margin. */
export function SummaryFigures({ totals, lineItems, taxRate }: SummaryData): ReactElement {
  const kinds = KIND_ORDER.filter((kind) => totals.byKind[kind] !== 0);
  const optional = optionalLines(lineItems);
  return (
    <div className="flex flex-col gap-4">
      {kinds.length > 0 ? (
        <dl className="flex flex-col gap-2 text-sm">
          {kinds.map((kind) => (
            <Row key={kind} label={LINE_ITEM_KIND[kind]} value={withCents(totals.byKind[kind])} />
          ))}
        </dl>
      ) : (
        <p className="text-muted-foreground text-sm">Totals add up here as you add lines.</p>
      )}
      <dl className="flex flex-col gap-2 border-t pt-3 text-sm">
        <Row label="Subtotal" value={withCents(totals.subtotal)} />
        {totals.discount > 0 && <Row label="Discount" value={withCents(-totals.discount)} />}
        <Row label={`Sales tax (${percent(taxRate, 2)})`} value={withCents(totals.tax)} />
      </dl>
      <div className="flex items-end justify-between gap-4 border-t pt-3">
        <span className="pb-1 font-medium text-sm">Total</span>
        <NumberTicker className="font-semibold text-3xl tracking-tight" format={withCents} value={totals.total} />
      </div>
      {optional.length > 0 && (
        <p className="-mt-1 flex items-baseline justify-between gap-4 text-muted-foreground text-xs">
          <span>{plural(optional.length, "optional add-on")} · not in the total</span>
          <span className="nums">+{withCents(optionalTotal(lineItems))}</span>
        </p>
      )}
      <ProfitabilityInset customLines={lineItems.filter(isCustomLine).length} totals={totals} />
    </div>
  );
}

export interface SummaryActionsProps {
  onPreview: () => void;
  onSave: () => void;
  onSend: () => void;
  editing: boolean;
}

/** Send leads; saving and previewing sit under it. */
export function SummaryActions({ onPreview, onSave, onSend, editing }: SummaryActionsProps): ReactElement {
  return (
    <div className="flex flex-col gap-2">
      <Button data-testid="estimate-send" onClick={onSend} size="lg">
        <SendIcon aria-hidden="true" />
        Send to customer
      </Button>
      <div className="grid grid-cols-2 gap-2">
        <Button data-testid="estimate-save" onClick={onSave} variant="outline">
          {editing ? "Save changes" : "Save draft"}
        </Button>
        <Button data-testid="estimate-preview" onClick={onPreview} variant="outline">
          <EyeIcon aria-hidden="true" />
          Preview
        </Button>
      </div>
    </div>
  );
}

function SummaryHeading({ customer, label }: { customer: Customer | undefined; label: string }): ReactElement {
  return (
    <div className="flex min-w-0 items-center gap-3">
      {customer ? (
        <span aria-hidden="true" className="inline-flex shrink-0">
          <PersonAvatar hue={customer.hue} initials={customer.initials} name={customer.name} size="md" />
        </span>
      ) : null}
      <div className="flex min-w-0 flex-col">
        <h2 className="font-semibold text-sm leading-5">Summary</h2>
        <p className="truncate text-[13px] text-muted-foreground leading-5">
          {label}
          {customer ? ` for ${customer.name}` : " · no customer yet"}
        </p>
      </div>
    </div>
  );
}

/** Desktop: the sticky panel beside the form. */
export function SummaryPanel({
  data,
  actions,
  label,
}: {
  data: SummaryData;
  actions: SummaryActionsProps;
  label: string;
}): ReactElement {
  return (
    <Card className="flex flex-col">
      <div className="flex flex-col gap-5 p-4 sm:p-5">
        <SummaryHeading customer={data.customer} label={label} />
        <SummaryFigures {...data} />
      </div>
      <div className="rounded-b-[calc(var(--radius-2xl)-1px)] border-t bg-muted/48 p-4 sm:p-5">
        <SummaryActions {...actions} />
      </div>
    </Card>
  );
}

/** Phones and narrow windows: the total pinned above the tab bar; it opens the full summary. */
export function SummaryBar({
  total,
  lineCount,
  margin,
  onOpen,
  className,
}: {
  total: number;
  lineCount: number;
  margin: number | undefined;
  onOpen: () => void;
  className?: string;
}): ReactElement {
  return (
    <div className={cn("sticky bottom-[calc(var(--shell-bottom,0px)+0.75rem)] z-20 mt-2", className)}>
      <div className="flex items-center gap-3 rounded-2xl border bg-popover/95 p-2 ps-4 shadow-lg/8 backdrop-blur-md supports-[backdrop-filter]:bg-popover/85">
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-muted-foreground text-xs leading-4">
            {plural(lineCount, "line")}
            {margin !== undefined && ` · ${percent(margin)} margin`}
          </span>
          <NumberTicker className="font-semibold text-lg leading-7 tracking-tight" format={withCents} value={total} />
        </div>
        <Button data-testid="estimate-review" onClick={onOpen}>
          Review & send
          <ChevronUpIcon aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

/** The summary as a bottom drawer (a side sheet on tablets), with the actions pinned below. */
export function SummarySheet({
  open,
  onOpenChange,
  data,
  actions,
  label,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data: SummaryData;
  actions: SummaryActionsProps;
  label: string;
}): ReactElement {
  return (
    <ResponsiveSheet
      description={`${label}${data.customer ? ` for ${data.customer.name}` : ""}`}
      footer={
        <div className="flex w-full flex-col gap-2">
          <SummaryActions {...actions} />
        </div>
      }
      onOpenChange={onOpenChange}
      open={open}
      size="sm"
      title="Summary"
    >
      <SummaryFigures {...data} />
    </ResponsiveSheet>
  );
}

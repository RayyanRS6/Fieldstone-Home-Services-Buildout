/**
 * The priced part of the proposal. Staff-built estimates list their lines by
 * kind with the rate behind each amount; calculator-built ones are the
 * customer's own selections, listed once, the way they chose them.
 */
import type { ReactElement } from "react";
import { lineTotal } from "@/lib/estimate";
import { cn } from "@/lib/utils";
import type { EstimateLineItem } from "@/types";
import { groupByKind, lineRate, paperMoney } from "../lib/lines";

const HEADING = "font-medium text-muted-foreground text-xs";

/*
 * Rate and amount get columns of their own only when the sheet is wide enough
 * to leave the item a real column (the sheet is a `@container/paper`); on a
 * narrower sheet the rate sits under the item's name.
 */
const THREE_COLUMNS = "@2xl/paper:grid-cols-[minmax(0,1fr)_9rem_7rem]";

function LineRow({ line, prefix = "" }: { line: EstimateLineItem; prefix?: string }): ReactElement {
  const rate = lineRate(line);
  return (
    <li className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-6 py-3", THREE_COLUMNS)}>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-pretty font-medium text-sm">{line.name}</span>
        {line.description && <span className="text-pretty text-muted-foreground text-xs leading-5">{line.description}</span>}
        <span className="nums text-muted-foreground text-xs @2xl/paper:hidden">{rate}</span>
      </div>
      <span className="nums hidden text-right text-muted-foreground text-sm @2xl/paper:block">{rate}</span>
      <span className="nums text-right font-medium text-sm">
        {prefix}
        {paperMoney(lineTotal(line))}
      </span>
    </li>
  );
}

/** Required lines grouped by kind, each group with its subtotal. */
export function GroupedLines({ lines }: { lines: EstimateLineItem[] }): ReactElement {
  const groups = groupByKind(lines.filter((line) => !line.optional));
  return (
    <div className="flex flex-col gap-6">
      <div aria-hidden="true" className={cn("hidden gap-x-6 border-b pb-2 @2xl/paper:grid", THREE_COLUMNS, HEADING)}>
        <span>Item</span>
        <span className="text-right">Quantity × rate</span>
        <span className="text-right">Amount</span>
      </div>
      {groups.map((group) => (
        <section aria-label={group.label} className="flex flex-col" key={group.kind}>
          <div className="flex items-baseline justify-between gap-4 border-b pb-2">
            <h4 className="font-semibold text-sm">{group.label}</h4>
            <span className="nums text-muted-foreground text-xs">{paperMoney(group.subtotal)}</span>
          </div>
          <ul className="divide-y divide-border/70">
            {group.lines.map((line) => (
              <LineRow key={line.id} line={line} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** A calculator estimate: label, the math behind it, amount. Discounts read as a quiet success. */
export function SelectionLines({ lines }: { lines: EstimateLineItem[] }): ReactElement {
  return (
    <section aria-label="Your selections" className="flex flex-col">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b pb-2">
        <h4 className="font-semibold text-sm">Your selections</h4>
        <span className="text-muted-foreground text-xs">As chosen in our online price calculator</span>
      </div>
      <ul className="divide-y divide-border/70">
        {lines
          .filter((line) => !line.optional)
          .map((line) => {
            const amount = lineTotal(line);
            return (
              <li className="flex items-baseline justify-between gap-6 py-3" key={line.id}>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-pretty font-medium text-sm">{line.name}</span>
                  {line.description && (
                    <span className="nums text-pretty text-muted-foreground text-xs leading-5">{line.description}</span>
                  )}
                </div>
                <span
                  className={cn(
                    "nums shrink-0 text-right text-sm",
                    amount < 0 ? "text-success-foreground" : "font-medium",
                  )}
                >
                  {paperMoney(amount)}
                </span>
              </li>
            );
          })}
      </ul>
    </section>
  );
}

/** Add-ons the customer can ask for, outside the total. */
export function OptionalAddOns({ lines }: { lines: EstimateLineItem[] }): ReactElement | null {
  const optional = lines.filter((line) => line.optional);
  if (optional.length === 0) return null;
  return (
    <section aria-label="Optional add-ons" className="flex flex-col rounded-xl border border-dashed p-4 @lg/paper:p-5">
      <div className="flex flex-col gap-0.5">
        <h4 className="font-semibold text-sm">Optional add-ons</h4>
        <p className="text-pretty text-muted-foreground text-xs">
          Not included in the total. Tell us which ones you’d like and we’ll add them.
        </p>
      </div>
      <ul className="mt-1 divide-y divide-border/70">
        {optional.map((line) => (
          <LineRow key={line.id} line={line} prefix="+" />
        ))}
      </ul>
    </section>
  );
}

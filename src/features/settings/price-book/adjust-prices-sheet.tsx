import { ArrowRightIcon, TrendingDownIcon, TrendingUpIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { FormField, FormRow } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import { PercentInput, useSelectPopupPlacement } from "@/components/shared/inputs";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { money, number, percent, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PriceBookItem } from "@/types";
import { averageMargin, marginClass } from "./price-book-utils";

type Direction = "raise" | "lower";
type Rounding = "cent" | "dollar";

const ROUNDING: Record<Rounding, string> = { cent: "To the cent", dollar: "To the whole dollar" };
const PREVIEW_ROWS = 5;

function adjust(price: number, ratio: number, direction: Direction, rounding: Rounding): number {
  const raw = price * (direction === "raise" ? 1 + ratio : 1 - ratio);
  const rounded = rounding === "dollar" ? Math.round(raw) : Math.round(raw * 100) / 100;
  return Math.max(0, rounded);
}

const average = (values: number[]): number => (values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : 0);

export interface AdjustPricesSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The items in the current view — the adjustment applies to exactly these. */
  items: PriceBookItem[];
  /** What the view is, for the description: "HVAC · Equipment". */
  scopeLabel: string;
  onApply: (changed: PriceBookItem[], summary: string) => void;
}

/** Raise or lower the unit price of every item in view by a percentage, with the effect previewed first. */
export function AdjustPricesSheet({ open, onOpenChange, items, scopeLabel, onApply }: AdjustPricesSheetProps): ReactElement {
  const placement = useSelectPopupPlacement();
  const [direction, setDirection] = useState<Direction>("raise");
  const [ratio, setRatio] = useState(0.05);
  const [rounding, setRounding] = useState<Rounding>("cent");
  const tooMuch = direction === "lower" ? ratio >= 1 : ratio > 1;
  const error = ratio === 0 ? "Enter a percentage" : tooMuch ? (direction === "lower" ? "Lower by less than 100%" : "Up to 100% at a time") : undefined;

  const preview = useMemo(
    () => items.map((item) => ({ item, next: adjust(item.unitPrice, ratio, direction, rounding) })),
    [items, ratio, direction, rounding],
  );
  const changed = preview.filter(({ item, next }) => next !== item.unitPrice);
  const before = {
    price: average(items.map((item) => item.unitPrice)),
    margin: averageMargin(items),
  };
  const after = {
    price: average(preview.map(({ next }) => next)),
    margin: averageMargin(preview.map(({ item, next }) => ({ unitPrice: next, unitCost: item.unitCost }))),
  };

  const submit = (): boolean => {
    if (error || changed.length === 0) return false;
    const verb = direction === "raise" ? "Raised" : "Lowered";
    // "5%" or "2.5%" — as typed, without padding zeros.
    const by = `${Number((ratio * 100).toFixed(1))}%`;
    onApply(
      changed.map(({ item, next }) => ({ ...item, unitPrice: next })),
      `${verb} ${plural(changed.length, "price")} by ${by}`,
    );
    return true;
  };

  return (
    <FormSheet
      description={`Changes the unit price of the ${plural(items.length, "item")} in view (${scopeLabel}). Costs stay as they are.`}
      onOpenChange={onOpenChange}
      onSubmit={submit}
      open={open}
      submitDisabled={Boolean(error) || changed.length === 0}
      submitLabel={changed.length > 0 ? `Update ${plural(changed.length, "price")}` : "Update prices"}
      title="Adjust prices"
    >
      <FormField label="Change">
        <SegmentedControl aria-label="Raise or lower prices" className="w-full" role="group">
          {(["raise", "lower"] as const).map((value) => {
            const active = direction === value;
            const Icon = value === "raise" ? TrendingUpIcon : TrendingDownIcon;
            return (
              <SegmentedControlItem
                aria-pressed={active}
                className="flex-1"
                data-pressed={active ? "" : undefined}
                key={value}
                onClick={() => setDirection(value)}
              >
                <Icon aria-hidden="true" />
                {value === "raise" ? "Raise prices" : "Lower prices"}
              </SegmentedControlItem>
            );
          })}
        </SegmentedControl>
      </FormField>
      <FormRow>
        <FormField error={error} label="By">
          <PercentInput digits={1} onChange={setRatio} value={ratio} />
        </FormField>
        <FormField label="Rounding">
          <Select items={ROUNDING} onValueChange={(next: Rounding | null) => next && setRounding(next)} value={rounding}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectPopup {...placement}>
              {(Object.keys(ROUNDING) as Rounding[]).map((value) => (
                <SelectItem key={value} value={value}>
                  {ROUNDING[value]}
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        </FormField>
      </FormRow>

      <section aria-label="Preview" className="flex flex-col gap-3 rounded-xl border p-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <div className="text-muted-foreground text-xs">Average price</div>
            <div className="nums mt-0.5 flex flex-wrap items-center gap-x-1.5 text-sm">
              <span className="text-muted-foreground">{money(before.price, { cents: true })}</span>
              <ArrowRightIcon aria-label="to" className="size-3.5 text-muted-foreground" />
              <span className="font-semibold">{money(after.price, { cents: true })}</span>
            </div>
          </div>
          <div>
            <div className="text-muted-foreground text-xs">Average margin</div>
            <div className="nums mt-0.5 flex flex-wrap items-center gap-x-1.5 text-sm">
              <span className="text-muted-foreground">{before.margin === undefined ? "—" : percent(before.margin)}</span>
              <ArrowRightIcon aria-label="to" className="size-3.5 text-muted-foreground" />
              <span className={cn("font-semibold", marginClass(after.margin))}>
                {after.margin === undefined ? "—" : percent(after.margin)}
              </span>
            </div>
          </div>
        </div>
        <ul className="-mx-4 divide-y border-t">
          {preview.slice(0, PREVIEW_ROWS).map(({ item, next }) => (
            <li className="flex min-w-0 items-center justify-between gap-3 px-4 py-2 text-sm" key={item.id}>
              <span className="min-w-0 truncate">{item.name}</span>
              <span className="nums flex shrink-0 items-center gap-1.5 whitespace-nowrap">
                <span className="text-muted-foreground">{money(item.unitPrice, { cents: true })}</span>
                <ArrowRightIcon aria-label="to" className="size-3.5 text-muted-foreground" />
                <span className="font-medium">{money(next, { cents: true })}</span>
              </span>
            </li>
          ))}
        </ul>
        {preview.length > PREVIEW_ROWS && (
          <p className="nums -mt-1 text-muted-foreground text-xs">
            and {number(preview.length - PREVIEW_ROWS)} more {preview.length - PREVIEW_ROWS === 1 ? "item" : "items"}
          </p>
        )}
      </section>
    </FormSheet>
  );
}

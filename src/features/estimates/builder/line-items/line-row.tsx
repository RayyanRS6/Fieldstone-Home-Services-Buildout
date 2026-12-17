import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVerticalIcon, Trash2Icon } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { type ReactElement, useEffect, useId, useRef } from "react";
import { MoneyInput, QuantityInput } from "@/components/shared/inputs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { lineTotal } from "@/lib/estimate";
import { money } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { EstimateLineItem } from "@/types";

/**
 * One row, two shapes from the same markup (a container query on the editor):
 *
 *   wide     ⋮⋮  name ··············  qty   unit price  total  🗑
 *                description ······························  ◯ Optional
 *
 *   compact  ⋮⋮  name ································  🗑
 *            description ··································
 *            qty ················  unit price ················
 *            ◯ Optional                                 total
 *
 * In the compact card everything under the name runs the full width, so a
 * stepper reading "130 sq ft" keeps room for its number.
 */
const ROW_GRID = cn(
  "grid items-center gap-x-2 gap-y-1.5",
  "grid-cols-[1.75rem_minmax(0,1fr)_minmax(0,1fr)_2.25rem]",
  "[grid-template-areas:'handle_name_name_remove'_'desc_desc_desc_desc'_'qty_qty_price_price'_'opt_opt_total_total']",
  // The stepper needs room for "1,850 sq ft" between its buttons.
  "@2xl:grid-cols-[1.75rem_minmax(0,1fr)_9rem_7.25rem_5.25rem_2.25rem]",
  "@2xl:[grid-template-areas:'handle_name_qty_price_total_remove'_'._desc_desc_desc_opt_opt']",
);

const EASE_OUT_QUINT = "cubic-bezier(0.22, 1, 0.36, 1)";

export interface LineRowProps {
  line: EstimateLineItem;
  /** Shows the name as missing (after a save attempt). */
  invalid: boolean;
  /** Focus the name field once mounted — a custom line that was just added. */
  autoFocus: boolean;
  onEdit: (changes: Partial<Omit<EstimateLineItem, "id">>) => void;
  onRemove: () => void;
}

export function LineRow({ line, invalid, autoFocus, onEdit, onRemove }: LineRowProps): ReactElement {
  const reduceMotion = useReducedMotion();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: line.id,
    transition: reduceMotion ? null : { duration: 200, easing: EASE_OUT_QUINT },
  });
  const nameRef = useRef<HTMLInputElement>(null);
  const id = useId();
  const label = line.name.trim() || "this line";
  const total = lineTotal(line);

  useEffect(() => {
    if (autoFocus) nameRef.current?.focus();
  }, [autoFocus]);

  return (
    <li
      className={cn(
        ROW_GRID,
        "relative -mx-2 bg-card px-2 py-3",
        // Lifted while dragged: a card of its own, the divider handed to the row below.
        isDragging && "z-10 rounded-xl border-transparent shadow-lg/10 ring-1 ring-border",
      )}
      data-line-id={line.id}
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              aria-label={`Reorder ${label}`}
              className="relative flex h-8 w-7 cursor-grab touch-none items-center justify-center self-center rounded-md text-muted-foreground outline-none transition-colors duration-150 [grid-area:handle] hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing pointer-coarse:after:absolute pointer-coarse:after:-inset-2"
              ref={setActivatorNodeRef}
              type="button"
              {...attributes}
              {...listeners}
            />
          }
        >
          <GripVerticalIcon aria-hidden="true" className="size-4" />
        </TooltipTrigger>
        <TooltipPopup>Drag to reorder</TooltipPopup>
      </Tooltip>

      <Input
        aria-invalid={invalid || undefined}
        aria-label="Item name"
        autoComplete="off"
        className="[grid-area:name]"
        onValueChange={(name) => onEdit({ name })}
        placeholder={invalid ? "Name this line" : "Item name"}
        ref={nameRef}
        value={line.name}
      />

      {/* Borderless until touched, so a row reads as one item rather than a stack of boxes. */}
      <Input
        aria-label={`Description of ${label}`}
        autoComplete="off"
        className="rounded-md outline-none transition-[background-color,box-shadow] duration-150 [grid-area:desc] focus-within:bg-background focus-within:ring-[3px] focus-within:ring-ring/24 hover:bg-accent/50 [&_input]:text-[13px] [&_input]:text-muted-foreground focus-within:[&_input]:text-foreground"
        onValueChange={(description) => onEdit({ description: description === "" ? undefined : description })}
        placeholder="Add a description"
        size="sm"
        unstyled
        value={line.description ?? ""}
      />

      <div className="min-w-0 [grid-area:qty]">
        <label className="sr-only" htmlFor={`${id}qty`}>
          Quantity of {label}
        </label>
        <QuantityInput id={`${id}qty`} onChange={(qty) => onEdit({ qty })} unit={line.unit} value={line.qty} />
      </div>

      <div className="min-w-0 [grid-area:price]">
        <label className="sr-only" htmlFor={`${id}price`}>
          Unit price of {label}
        </label>
        {/* Calculator discounts are negative lines; let them stay negative. */}
        <MoneyInput
          id={`${id}price`}
          min={line.unitPrice < 0 ? -1_000_000 : 0}
          onChange={(unitPrice) => onEdit({ unitPrice: unitPrice ?? 0 })}
          value={line.unitPrice}
        />
      </div>

      <div className="flex min-w-0 flex-col items-end justify-center self-center [grid-area:total]">
        <span
          className={cn("nums whitespace-nowrap font-medium text-sm", line.optional && "text-muted-foreground")}
          title={line.optional ? "Optional — not in the total" : undefined}
        >
          {line.optional ? "+" : ""}
          {money(total, { cents: !Number.isInteger(total) })}
        </span>
      </div>

      <label
        className="relative flex w-fit cursor-pointer select-none items-center gap-2 self-center text-muted-foreground text-xs [grid-area:opt] @2xl:justify-self-end pointer-coarse:after:absolute pointer-coarse:after:-inset-y-2.5 pointer-coarse:after:inset-x-0"
        title="An add-on the customer can choose; it stays out of the total"
      >
        <Switch
          checked={line.optional === true}
          onCheckedChange={(checked) => onEdit({ optional: checked ? true : undefined })}
        />
        Optional
      </label>

      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              aria-label={`Remove ${label}`}
              className="self-center justify-self-end text-muted-foreground [grid-area:remove] hover:text-foreground"
              onClick={onRemove}
              size="icon-sm"
              variant="ghost"
            />
          }
        >
          <Trash2Icon aria-hidden="true" />
        </TooltipTrigger>
        <TooltipPopup>Remove line</TooltipPopup>
      </Tooltip>
    </li>
  );
}

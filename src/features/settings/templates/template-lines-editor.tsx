import { EllipsisIcon, ListPlusIcon, Trash2Icon } from "lucide-react";
import { type ChangeEvent, type ReactElement, type ReactNode, useId } from "react";
import { MoneyInput } from "@/components/shared/inputs";
import { PriceBookPicker } from "@/components/shared/pickers";
import { MENU_POPUP } from "@/components/shell/menu-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import {
  Menu,
  MenuCheckboxItem,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from "@/components/ui/menu";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { LINE_ITEM_KIND } from "@/data/labels";
import { cn } from "@/lib/utils";
import type { LineItemKind, ModuleId } from "@/types";
import { blankLine, type DraftLine, lineFromItem } from "./template-utils";

const KINDS = Object.keys(LINE_ITEM_KIND) as LineItemKind[];
const KIND_SHORT: Record<LineItemKind, string> = {
  labor: "Labor",
  material: "Material",
  equipment: "Equipment",
  permit: "Permit",
  other: "Other",
};

/** Wide sheet: one row per line under a header. */
const ROW = "@2xl:grid-cols-[minmax(0,1fr)_4.5rem_4.5rem_7rem_7rem_2rem] @2xl:items-center @2xl:gap-x-2";
/** Narrow (drawer): the name with its menu, then quantity and unit, then price and cost, each labelled. */
const HALF = "grow basis-[calc(50%-0.375rem)] @2xl:basis-auto";

function Cell({ label, children, className, htmlFor }: { label: string; children: ReactNode; className?: string; htmlFor?: string }): ReactElement {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <label className="text-muted-foreground text-xs @2xl:sr-only" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
    </div>
  );
}

interface LineRowProps {
  line: DraftLine;
  index: number;
  invalid: { name: boolean; qty: boolean };
  onChange: (patch: Partial<DraftLine>) => void;
  onRemove: () => void;
}

function LineRow({ line, index, invalid, onChange, onRemove }: LineRowProps): ReactElement {
  const id = useId();
  const label = line.name.trim() || `line ${index + 1}`;
  return (
    <li
      className={cn(ROW, "flex min-w-0 flex-wrap gap-x-3 gap-y-2 border-b py-3 last:border-b-0 @2xl:grid @2xl:py-2")}
      data-testid="template-line"
    >
      <Cell className="basis-[calc(100%-2.75rem)] @2xl:basis-auto" htmlFor={`${id}-name`} label="Item">
        <InputGroup>
          <InputGroupInput
            aria-invalid={invalid.name || undefined}
            id={`${id}-name`}
            onChange={(event: ChangeEvent<HTMLInputElement>) => onChange({ name: event.target.value })}
            placeholder="What the customer sees"
            value={line.name}
          />
          <InputGroupAddon align="inline-end">
            <InputGroupText className="text-xs">
              {line.optional ? "Optional · " : ""}
              {KIND_SHORT[line.kind]}
            </InputGroupText>
          </InputGroupAddon>
        </InputGroup>
      </Cell>
      {/* Beside the name in a drawer; the last column of the row in a wide sheet. */}
      <div className="flex w-8 shrink-0 items-end justify-end self-end @2xl:order-last @2xl:self-center">
        <Menu>
          <Tooltip>
            <TooltipTrigger
              render={
                <MenuTrigger render={<Button aria-label={`Options for ${label}`} size="icon-sm" variant="ghost" />} />
              }
            >
              <EllipsisIcon aria-hidden="true" />
            </TooltipTrigger>
            <TooltipPopup>Line options</TooltipPopup>
          </Tooltip>
          <MenuPopup align="end" className={cn("min-w-48", MENU_POPUP)}>
            <MenuGroup>
              <MenuGroupLabel>Kind</MenuGroupLabel>
              <MenuRadioGroup onValueChange={(kind: LineItemKind) => onChange({ kind })} value={line.kind}>
                {KINDS.map((kind) => (
                  <MenuRadioItem key={kind} value={kind}>
                    {LINE_ITEM_KIND[kind]}
                  </MenuRadioItem>
                ))}
              </MenuRadioGroup>
            </MenuGroup>
            <MenuSeparator />
            <MenuCheckboxItem checked={line.optional} onCheckedChange={(optional) => onChange({ optional })}>
              Optional add-on
            </MenuCheckboxItem>
            <MenuSeparator />
            <MenuItem onClick={onRemove} variant="destructive">
              <Trash2Icon aria-hidden="true" />
              Remove line
            </MenuItem>
          </MenuPopup>
        </Menu>
      </div>
      <Cell className={HALF} htmlFor={`${id}-qty`} label="Qty">
        <Input
          aria-invalid={invalid.qty || undefined}
          className="nums"
          id={`${id}-qty`}
          inputMode="decimal"
          onChange={(event: ChangeEvent<HTMLInputElement>) => onChange({ qty: event.target.value.replace(/[^\d.]/g, "") })}
          value={line.qty}
        />
      </Cell>
      <Cell className={HALF} htmlFor={`${id}-unit`} label="Unit">
        <Input
          id={`${id}-unit`}
          onChange={(event: ChangeEvent<HTMLInputElement>) => onChange({ unit: event.target.value })}
          value={line.unit}
        />
      </Cell>
      <Cell className={HALF} htmlFor={`${id}-price`} label="Unit price">
        <MoneyInput id={`${id}-price`} onChange={(unitPrice) => onChange({ unitPrice })} value={line.unitPrice} />
      </Cell>
      <Cell className={HALF} htmlFor={`${id}-cost`} label="Unit cost">
        <MoneyInput id={`${id}-cost`} onChange={(unitCost) => onChange({ unitCost })} value={line.unitCost} />
      </Cell>
    </li>
  );
}

export interface LineErrors {
  /** Keys of lines without a name or with a quantity that is not above zero. */
  name: Set<string>;
  qty: Set<string>;
}

interface TemplateLinesEditorProps {
  lines: DraftLine[];
  onChange: (lines: DraftLine[]) => void;
  moduleId: ModuleId;
  errors: LineErrors;
}

/** The template's line items, edited like the rows of an estimate. */
export function TemplateLinesEditor({ lines, onChange, moduleId, errors }: TemplateLinesEditorProps): ReactElement {
  const update = (key: string, patch: Partial<DraftLine>): void =>
    onChange(lines.map((line) => (line.key === key ? { ...line, ...patch } : line)));

  return (
    <div className="@container flex min-w-0 flex-col gap-3">
      {lines.length > 0 && (
        <div className="min-w-0 rounded-xl border px-3">
          <div aria-hidden="true" className={cn(ROW, "hidden border-b py-2 text-muted-foreground text-xs @2xl:grid")}>
            <span>Item</span>
            <span>Qty</span>
            <span>Unit</span>
            <span>Unit price</span>
            <span>Unit cost</span>
            <span />
          </div>
          <ul aria-label="Line items" className="flex min-w-0 flex-col">
            {lines.map((line, index) => (
              <LineRow
                index={index}
                invalid={{ name: errors.name.has(line.key), qty: errors.qty.has(line.key) }}
                key={line.key}
                line={line}
                onChange={(patch) => update(line.key, patch)}
                onRemove={() => onChange(lines.filter((l) => l.key !== line.key))}
              />
            ))}
          </ul>
        </div>
      )}
      <div className="flex min-w-0 flex-col gap-2 @md:flex-row">
        <PriceBookPicker
          className="min-w-0 flex-1"
          moduleId={moduleId}
          onPick={(item) => onChange([...lines, lineFromItem(item)])}
        />
        <Button onClick={() => onChange([...lines, blankLine()])} variant="outline">
          <ListPlusIcon aria-hidden="true" />
          Blank line
        </Button>
      </div>
    </div>
  );
}

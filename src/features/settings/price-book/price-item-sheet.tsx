import { CheckIcon, Trash2Icon } from "lucide-react";
import { type ChangeEvent, type ReactElement, useMemo, useState } from "react";
import { FormField, FormRow } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import { MoneyInput, useSelectPopupPlacement } from "@/components/shared/inputs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { LINE_ITEM_KIND } from "@/data/labels";
import type { ModuleCatalog } from "@/lib/catalog";
import { cn } from "@/lib/utils";
import type { LineItemKind, PriceBookItem } from "@/types";
import { COMMON_UNITS, marginClass, marginLabel, marginOf } from "./price-book-utils";

const KINDS = Object.keys(LINE_ITEM_KIND) as LineItemKind[];

interface Draft {
  name: string;
  description: string;
  kind: LineItemKind;
  group: string;
  unit: string;
  unitPrice: number | undefined;
  unitCost: number | undefined;
  /** Granted categories ticked in "Used for". */
  categoryIds: string[];
  active: boolean;
}

type Errors = Partial<Record<"name" | "group" | "unit" | "unitPrice", string>>;

function draftFrom(item: PriceBookItem | undefined, grantedIds: Set<string>): Draft {
  return {
    name: item?.name ?? "",
    description: item?.description ?? "",
    kind: item?.kind ?? "material",
    group: item?.group ?? "",
    unit: item?.unit ?? "ea",
    unitPrice: item?.unitPrice,
    unitCost: item?.unitCost,
    categoryIds: (item?.categoryIds ?? []).filter((id) => grantedIds.has(id)),
    active: item?.active ?? true,
  };
}

function validate(draft: Draft): Errors {
  const errors: Errors = {};
  if (!draft.name.trim()) errors.name = "Name the item the way it should read on an estimate";
  if (!draft.group.trim()) errors.group = "Pick or type a group";
  if (!draft.unit.trim()) errors.unit = "Add a unit, like ea or hr";
  if (draft.unitPrice === undefined) errors.unitPrice = "Enter what the customer pays per unit";
  return errors;
}

/** Quick picks under a free-text field. */
function Suggestions({ options, value, onPick, label }: { options: string[]; value: string; onPick: (value: string) => void; label: string }): ReactElement | null {
  if (options.length === 0) return null;
  return (
    <div aria-label={label} className="flex flex-wrap gap-1.5" role="group">
      {options.map((option) => {
        const chosen = option === value.trim();
        return (
          <Button
            aria-pressed={chosen}
            className={cn(!chosen && "text-muted-foreground hover:text-foreground")}
            key={option}
            onClick={() => onPick(option)}
            size="xs"
            variant={chosen ? "secondary" : "outline"}
          >
            {option}
          </Button>
        );
      })}
    </div>
  );
}

export interface PriceItemSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The item being edited; a new item when absent. */
  item?: PriceBookItem;
  /** The industry the item belongs to (a new item is added to it). */
  entry: ModuleCatalog;
  onSave: (item: PriceBookItem) => void;
  onDelete?: (item: PriceBookItem) => void;
  /** Id for a new item. */
  newId: () => string;
}

/**
 * Add or edit one price-book item. Mount it fresh for each opening (key it):
 * the form starts from the item as it is in the store right now.
 */
export function PriceItemSheet({ open, onOpenChange, item, entry, onSave, onDelete, newId }: PriceItemSheetProps): ReactElement {
  const placement = useSelectPopupPlacement();
  const grantedIds = useMemo(() => new Set(entry.granted.map((category) => category.id)), [entry.granted]);
  const groups = useMemo(() => [...new Set(entry.priceBook.map((p) => p.group))].sort((a, b) => a.localeCompare(b)), [entry.priceBook]);
  const units = useMemo(() => [...new Set([...entry.priceBook.map((p) => p.unit), ...COMMON_UNITS])].slice(0, 8), [entry.priceBook]);
  const [draft, setDraft] = useState<Draft>(() => draftFrom(item, grantedIds));
  const [errors, setErrors] = useState<Errors>({});
  const margin = draft.unitPrice !== undefined ? marginOf({ unitPrice: draft.unitPrice, unitCost: draft.unitCost ?? 0 }) : undefined;

  const set = <K extends keyof Draft>(key: K, value: Draft[K]): void => {
    setDraft((current) => ({ ...current, [key]: value }));
    if (key in errors) setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const toggleCategory = (id: string): void =>
    set("categoryIds", draft.categoryIds.includes(id) ? draft.categoryIds.filter((c) => c !== id) : [...draft.categoryIds, id]);

  const submit = (): boolean => {
    const found = validate(draft);
    setErrors(found);
    if (Object.keys(found).length > 0 || draft.unitPrice === undefined) return false;
    // Ticking nothing makes it a general item. Categories outside the plan ride along with a ticked one,
    // so the item is still filed right if the platform admin widens the scope later. The item's own order is kept
    // (its first category is the one the list files it under); newly ticked ones follow.
    const ticked = draft.categoryIds.filter((id) => grantedIds.has(id));
    const outsidePlan = (item?.categoryIds ?? []).filter((id) => !grantedIds.has(id));
    const categoryIds = ticked.length > 0 ? [...ticked, ...outsidePlan] : [];
    const description = draft.description.trim();
    const next: PriceBookItem = {
      id: item?.id ?? newId(),
      moduleId: entry.module.id,
      kind: draft.kind,
      name: draft.name.trim(),
      unit: draft.unit.trim(),
      unitPrice: draft.unitPrice,
      unitCost: draft.unitCost ?? 0,
      group: draft.group.trim(),
      active: draft.active,
      ...(description ? { description } : {}),
      ...(categoryIds.length > 0 ? { categoryIds } : {}),
    };
    onSave(next);
    return true;
  };

  return (
    <FormSheet
      description={item ? `${entry.module.name} price book` : `Adds to your ${entry.module.name} price book.`}
      footerStart={
        item && onDelete ? (
          <Button onClick={() => onDelete(item)} variant="destructive-outline">
            <Trash2Icon aria-hidden="true" />
            Delete
          </Button>
        ) : undefined
      }
      onOpenChange={onOpenChange}
      onSubmit={submit}
      open={open}
      submitLabel={item ? "Save item" : "Add item"}
      title={item ? "Edit item" : "Add a price-book item"}
    >
      <FormField error={errors.name} label="Name">
        <Input
          onChange={(event: ChangeEvent<HTMLInputElement>) => set("name", event.target.value)}
          placeholder="e.g. Shower valve replacement"
          value={draft.name}
        />
      </FormField>
      <FormField hint="Shown under the line on estimates." label="Description" optional>
        <Textarea
          onChange={(event: ChangeEvent<HTMLTextAreaElement>) => set("description", event.target.value)}
          rows={2}
          value={draft.description}
        />
      </FormField>
      <FormRow>
        <FormField label="Kind">
          <Select
            items={Object.fromEntries(KINDS.map((kind) => [kind, LINE_ITEM_KIND[kind]]))}
            onValueChange={(next: LineItemKind | null) => next && set("kind", next)}
            value={draft.kind}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectPopup {...placement}>
              {KINDS.map((kind) => (
                <SelectItem key={kind} value={kind}>
                  {LINE_ITEM_KIND[kind]}
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        </FormField>
        <FormField error={errors.unit} label="Unit">
          <Input
            onChange={(event: ChangeEvent<HTMLInputElement>) => set("unit", event.target.value)}
            placeholder="ea"
            value={draft.unit}
          />
        </FormField>
      </FormRow>
      <Suggestions label="Common units" onPick={(unit) => set("unit", unit)} options={units} value={draft.unit} />
      <FormField error={errors.group} hint="Groups order the price book and the estimate picker." label="Group">
        <Input
          onChange={(event: ChangeEvent<HTMLInputElement>) => set("group", event.target.value)}
          placeholder="e.g. Fixtures"
          value={draft.group}
        />
      </FormField>
      <Suggestions label="Existing groups" onPick={(group) => set("group", group)} options={groups} value={draft.group} />
      <FormRow>
        <FormField error={errors.unitPrice} label="Unit price">
          <MoneyInput onChange={(value) => set("unitPrice", value)} value={draft.unitPrice} />
        </FormField>
        <FormField
          hint={
            <>
              Margin <span className={cn("nums font-medium", marginClass(margin))}>{marginLabel(margin)}</span>
            </>
          }
          label="Unit cost"
          optional
        >
          <MoneyInput onChange={(value) => set("unitCost", value)} value={draft.unitCost} />
        </FormField>
      </FormRow>
      {entry.granted.length > 1 && (
        <FormField
          hint={draft.categoryIds.length === 0 ? "Not tied to a service: offered on every job of the trade." : "Offered first when quoting these services."}
          label="Used for"
          optional
        >
          <div aria-label="Used for" className="flex flex-wrap gap-1.5" role="group">
            {entry.granted.map((category) => {
              const on = draft.categoryIds.includes(category.id);
              return (
                <Button
                  aria-pressed={on}
                  className={cn("rounded-full before:rounded-full", !on && "text-muted-foreground hover:text-foreground")}
                  key={category.id}
                  onClick={() => toggleCategory(category.id)}
                  size="sm"
                  variant={on ? "secondary" : "outline"}
                >
                  {on && <CheckIcon aria-hidden="true" />}
                  {category.name}
                </Button>
              );
            })}
          </div>
        </FormField>
      )}
      <label className="flex items-start justify-between gap-4 rounded-xl border p-3.5">
        <span className="min-w-0">
          <span className="block font-medium text-sm">Active</span>
          <span className="block text-muted-foreground text-xs">Inactive items stay on old estimates but can’t be added to new ones.</span>
        </span>
        <Switch checked={draft.active} onCheckedChange={(active) => set("active", active)} />
      </label>
    </FormSheet>
  );
}

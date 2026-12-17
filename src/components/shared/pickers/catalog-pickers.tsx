import { SearchIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { Money } from "@/components/shared/money";
import {
  Combobox,
  ComboboxCollection,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxGroupLabel,
  ComboboxInput,
  ComboboxList,
} from "@/components/ui/combobox";
import { LINE_ITEM_KIND } from "@/data/labels";
import { MODULE_BY_ID } from "@/data/modules";
import { estimateTotals } from "@/lib/estimate";
import { money, plural } from "@/lib/format";
import { useCatalog } from "@/store";
import type { EstimateTemplate, ModuleId, PriceBookItem } from "@/types";
import { OptionText, PickerCombobox, PickerEmpty, PickerOption, PickerPopup, PickerValue } from "./parts";
import { filterGroups, type PickerGroup, searchIndex } from "./search";

/* ── estimate template ─────────────────────────────────────────────────── */

/** The template's price before tax: its required lines, as `estimateTotals` adds them up. */
function templateTotal(template: EstimateTemplate): number {
  const lineItems = template.lineItems.map((line, index) => ({ ...line, id: `${template.id}-${index}` }));
  return estimateTotals({ lineItems, discount: 0, taxRate: 0 }).total;
}

const templateLabel = (template: EstimateTemplate): string => template.name;

const templateIndex = (template: EstimateTemplate): string =>
  searchIndex(template.name, template.description, MODULE_BY_ID[template.moduleId].name);

function TemplateOption({ template }: { template: EstimateTemplate }): ReactElement {
  const lines = plural(template.lineItems.length, "line");
  return (
    <>
      <OptionText
        primary={template.name}
        secondary={template.usageCount > 0 ? `${lines} · used ${plural(template.usageCount, "time")}` : lines}
      />
      <Money className="shrink-0 font-medium" value={templateTotal(template)} />
    </>
  );
}

const renderTemplateOption = (template: EstimateTemplate): ReactElement => <TemplateOption template={template} />;

const renderTemplateValue = (template: EstimateTemplate): ReactElement => (
  <PickerValue hint={money(templateTotal(template))}>{template.name}</PickerValue>
);

export interface TemplatePickerProps {
  /** Only this module's templates. Without it, every in-scope template, grouped by module. */
  moduleId?: ModuleId;
  /** Template id. */
  value: string | undefined;
  onChange: (templateId: string | undefined) => void;
  disabled?: boolean;
  className?: string;
  id?: string;
}

/**
 * Choose one of the company's estimate templates — only those inside its
 * service scope. Rows show the line count and the pre-tax total.
 *
 * @example
 * <TemplatePicker moduleId={moduleId} value={templateId} onChange={setTemplateId} />
 */
export function TemplatePicker({
  moduleId,
  value,
  onChange,
  disabled,
  className,
  id,
}: TemplatePickerProps): ReactElement {
  const catalog = useCatalog();
  const groups = useMemo((): PickerGroup<EstimateTemplate>[] => {
    if (moduleId) return [{ label: "", items: catalog.byModule[moduleId]?.templates ?? [] }];
    const byModule = catalog.modules
      .filter((entry) => entry.templates.length > 0)
      .map((entry) => ({ label: entry.module.name, items: entry.templates }));
    // One module needs no heading.
    return byModule.length === 1 ? [{ label: "", items: byModule[0].items }] : byModule;
  }, [catalog, moduleId]);

  return (
    <PickerCombobox
      className={className}
      disabled={disabled}
      emptyHint="Search by name or description."
      emptyMessage="No estimate templates yet"
      getLabel={templateLabel}
      getSearchIndex={templateIndex}
      groups={groups}
      id={id}
      noun="templates"
      onChange={onChange}
      placeholder="Start from a template"
      popupClassName="min-w-80"
      renderOption={renderTemplateOption}
      renderValue={renderTemplateValue}
      searchPlaceholder="Search templates…"
      value={value}
    />
  );
}

/* ── price book ────────────────────────────────────────────────────────── */

const priceBookLabel = (item: PriceBookItem): string => item.name;

const priceBookIndex = (item: PriceBookItem): string =>
  searchIndex(item.name, item.description, item.group, LINE_ITEM_KIND[item.kind]);

/** Sections by `item.group`, in price-book order. Across trades the trade leads: "Plumbing · Fixtures". */
function groupPriceBook(items: PriceBookItem[]): PickerGroup<PriceBookItem>[] {
  const acrossModules = new Set(items.map((item) => item.moduleId)).size > 1;
  const sections = new Map<string, PriceBookItem[]>();
  for (const item of items) {
    const label = acrossModules ? `${MODULE_BY_ID[item.moduleId].name} · ${item.group}` : item.group;
    const section = sections.get(label);
    if (section) section.push(item);
    else sections.set(label, [item]);
  }
  return Array.from(sections, ([label, sectionItems]) => ({ label, items: sectionItems }));
}

function PriceBookOption({ item }: { item: PriceBookItem }): ReactElement {
  return (
    <>
      <OptionText primary={item.name} secondary={item.description ?? LINE_ITEM_KIND[item.kind]} />
      <span className="shrink-0 text-end text-xs">
        <Money
          className="font-medium text-foreground text-sm"
          cents={!Number.isInteger(item.unitPrice)}
          value={item.unitPrice}
        />
        <span className="text-muted-foreground"> / {item.unit}</span>
      </span>
    </>
  );
}

export interface PriceBookPickerProps {
  /** Only this module's items. Without it, every in-scope item. */
  moduleId?: ModuleId;
  /** Called with the chosen item; the search then clears, ready for the next one. */
  onPick: (item: PriceBookItem) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
}

/**
 * Search the company's active, in-scope price book and add an item — it holds
 * no value of its own. Grouped by price-book group; rows show unit and unit price.
 *
 * @example
 * <PriceBookPicker moduleId={estimate.moduleId} onPick={(item) => addLine(lineFromPriceBook(item))} />
 */
export function PriceBookPicker({
  moduleId,
  onPick,
  placeholder = "Add from the price book…",
  disabled,
  className,
  id,
}: PriceBookPickerProps): ReactElement {
  const catalog = useCatalog();
  const [query, setQuery] = useState("");
  const trimmed = query.trim();

  const groups = useMemo(() => {
    const items = moduleId ? (catalog.byModule[moduleId]?.priceBook ?? []) : catalog.priceBook;
    return groupPriceBook(items.filter((item) => item.active));
  }, [catalog, moduleId]);
  const visible = useMemo(() => filterGroups(groups, trimmed, priceBookIndex), [groups, trimmed]);

  return (
    <Combobox<PriceBookItem>
      autoHighlight
      disabled={disabled}
      filteredItems={visible}
      inputValue={query}
      items={groups}
      itemToStringLabel={priceBookLabel}
      onInputValueChange={(next, details) => {
        // Choosing an item would copy its name into the field; the field is for the next search.
        if (details.reason !== "item-press") setQuery(next);
      }}
      onValueChange={(item) => {
        if (!item) return;
        onPick(item);
        setQuery("");
      }}
      value={null}
    >
      <ComboboxInput
        aria-label="Search the price book"
        className={className}
        id={id}
        placeholder={placeholder}
        startAddon={<SearchIcon />}
      />
      <PickerPopup className="min-w-80">
        <ComboboxEmpty>
          <PickerEmpty
            hint="Search by name, group or description."
            message="The price book is empty"
            noun="items"
            query={trimmed}
          />
        </ComboboxEmpty>
        <ComboboxList>
          {(group: PickerGroup<PriceBookItem>) => (
            <ComboboxGroup items={group.items} key={group.label}>
              <ComboboxGroupLabel>{group.label}</ComboboxGroupLabel>
              <ComboboxCollection>
                {(item: PriceBookItem) => (
                  <PickerOption key={item.id} value={item}>
                    <PriceBookOption item={item} />
                  </PickerOption>
                )}
              </ComboboxCollection>
            </ComboboxGroup>
          )}
        </ComboboxList>
      </PickerPopup>
    </Combobox>
  );
}

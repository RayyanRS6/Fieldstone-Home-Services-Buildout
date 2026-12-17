import { BookOpenIcon, PercentIcon, PlusIcon } from "lucide-react";
import { type ReactElement, useCallback, useMemo, useState } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { FilterSelect, SearchInput, Toolbar } from "@/components/shared/toolbar";
import { Button } from "@/components/ui/button";
import { LINE_ITEM_KIND } from "@/data/labels";
import { number, percent, plural } from "@/lib/format";
import { notify } from "@/lib/notify";
import { useCatalog, useCurrentCompany, useWorkspaceActions } from "@/store";
import type { LineItemKind, ModuleId, PriceBookItem } from "@/types";
import { SavedIndicator } from "../shared/saved-indicator";
import { useSavedFlash } from "../shared/use-saved-flash";
import { TabBody, TabHeader } from "../shared/tab-header";
import { AdjustPricesSheet } from "./adjust-prices-sheet";
import { IndustrySwitch } from "./industry-switch";
import { NoMatchingItems, PriceBookTable } from "./price-book-table";
import { averageMargin, customItemId } from "./price-book-utils";
import { PriceItemSheet } from "./price-item-sheet";

/** A sheet is remounted for every opening (`session`), so its form starts from the store as it is then. */
interface SheetState {
  session: number;
  open: boolean;
  item?: PriceBookItem;
}

const KIND_ORDER = Object.keys(LINE_ITEM_KIND) as LineItemKind[];

function matches(item: PriceBookItem, query: string): boolean {
  if (!query) return true;
  const haystack = `${item.name} ${item.description ?? ""} ${item.group}`.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .every((word) => haystack.includes(word));
}

export default function PriceBookTab(): ReactElement {
  const company = useCurrentCompany();
  const catalog = useCatalog();
  const actions = useWorkspaceActions();
  const { saved, markSaved } = useSavedFlash();

  const [chosen, setChosen] = useState<ModuleId | undefined>(undefined);
  const entry = (chosen ? catalog.byModule[chosen] : undefined) ?? catalog.modules[0];
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<string>("all");
  const [kind, setKind] = useState<LineItemKind | "all">("all");
  const [sheet, setSheet] = useState<SheetState>({ session: 0, open: false });
  const [adjust, setAdjust] = useState({ session: 0, open: false });
  // The item stays set while the dialog animates closed, so its text does not blank out.
  const [deleting, setDeleting] = useState<{ open: boolean; item?: PriceBookItem }>({ open: false });

  const items = useMemo(() => entry?.priceBook ?? [], [entry]);
  const groups = useMemo(() => [...new Set(items.map((item) => item.group))].sort((a, b) => a.localeCompare(b)), [items]);
  const kinds = useMemo(() => KIND_ORDER.filter((k) => items.some((item) => item.kind === k)), [items]);
  const trimmed = query.trim();
  const filtered = useMemo(
    () =>
      items.filter(
        (item) => (group === "all" || item.group === group) && (kind === "all" || item.kind === kind) && matches(item, trimmed),
      ),
    [items, group, kind, trimmed],
  );
  const filtering = group !== "all" || kind !== "all" || trimmed !== "";
  const activeCount = filtered.filter((item) => item.active).length;
  const margin = averageMargin(filtered);

  const clearFilters = (): void => {
    setQuery("");
    setGroup("all");
    setKind("all");
  };

  const chooseIndustry = (moduleId: ModuleId): void => {
    setChosen(moduleId);
    // Groups and kinds belong to one trade.
    setGroup("all");
    setKind("all");
  };

  const save = useCallback(
    (item: PriceBookItem): void => {
      actions.upsertPriceBookItem(item);
      markSaved();
    },
    [actions, markSaved],
  );
  const edit = useCallback((item: PriceBookItem): void => {
    setSheet((current) => ({ session: current.session + 1, open: true, item }));
  }, []);
  const duplicate = useCallback(
    (item: PriceBookItem): void => {
      const copy = { ...item, id: customItemId(company.id), name: `${item.name} (copy)` };
      actions.upsertPriceBookItem(copy);
      notify.success("Item duplicated", copy.name);
    },
    [actions, company.id],
  );
  const askDelete = useCallback((item: PriceBookItem): void => setDeleting({ open: true, item }), []);

  if (!entry) {
    return (
      <TabBody>
        <TabHeader title="Price book" />
        <SectionCard>
          <EmptyState
            compact
            description="Your price book arrives with the first trade your platform admin activates."
            icon={BookOpenIcon}
            title="No price book yet"
          />
        </SectionCard>
      </TabBody>
    );
  }

  const scopeLabel = [
    entry.module.name,
    group !== "all" ? group : undefined,
    kind !== "all" ? LINE_ITEM_KIND[kind] : undefined,
    trimmed ? `matching “${trimmed}”` : undefined,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <TabBody>
      <TabHeader
        actions={
          <>
            <Button
              disabled={filtered.length === 0}
              onClick={() => setAdjust((current) => ({ session: current.session + 1, open: true }))}
              variant="outline"
            >
              <PercentIcon aria-hidden="true" />
              Adjust prices
            </Button>
            <Button data-testid="price-book-add" onClick={() => setSheet((current) => ({ session: current.session + 1, open: true }))}>
              <PlusIcon aria-hidden="true" />
              Add item
            </Button>
          </>
        }
        description="What you charge and what it costs you. Estimates, templates and your public estimator all price from here."
        title="Price book"
      />

      <div className="flex min-w-0 flex-col gap-3">
        {catalog.modules.length > 1 && (
          <IndustrySwitch
            count={(module) => module.priceBook.length}
            modules={catalog.modules}
            onChange={chooseIndustry}
            value={entry.module.id}
          />
        )}
        <Toolbar>
          <SearchInput className="flex-[1_1_12rem] sm:max-w-64" onChange={setQuery} placeholder="Search items" value={query} />
          {groups.length > 1 && (
            <FilterSelect
              allLabel="All"
              label="Group"
              onChange={setGroup}
              options={groups.map((value) => ({ value, label: value }))}
              value={group}
            />
          )}
          {kinds.length > 1 && (
            <FilterSelect
              allLabel="All"
              label="Kind"
              onChange={setKind}
              options={kinds.map((value) => ({ value, label: LINE_ITEM_KIND[value] }))}
              value={kind}
            />
          )}
        </Toolbar>
      </div>

      <SectionCard
        action={<SavedIndicator corner saved={saved} />}
        description={
          items.length === 0 ? undefined : (
            <span className="nums">
              {filtering ? `${number(filtered.length)} of ${plural(items.length, "item")}` : plural(items.length, "item")}
              {filtered.length > 0 && (
                <>
                  {" "}
                  · {number(activeCount)} active · {margin === undefined ? "no prices yet" : `${percent(margin)} average margin`}
                </>
              )}
            </span>
          )
        }
        flush
        title={catalog.modules.length > 1 ? `${entry.module.name} items` : "Items"}
      >
        {items.length === 0 ? (
          <EmptyState
            action={
              <Button onClick={() => setSheet((current) => ({ session: current.session + 1, open: true }))} size="sm">
                <PlusIcon aria-hidden="true" />
                Add item
              </Button>
            }
            compact
            description={`Add the labor rates, materials and fees you quote on ${entry.module.name} jobs.`}
            icon={BookOpenIcon}
            title={`No ${entry.module.name} items yet`}
          />
        ) : (
          <PriceBookTable
            categories={entry.granted}
            empty={<NoMatchingItems onClear={clearFilters} />}
            items={filtered}
            onChange={save}
            onDelete={askDelete}
            onDuplicate={duplicate}
            onEdit={edit}
          />
        )}
      </SectionCard>

      <PriceItemSheet
        entry={entry}
        item={sheet.item}
        key={`item-${sheet.session}`}
        newId={() => customItemId(company.id)}
        onDelete={(item) => {
          setSheet((current) => ({ ...current, open: false }));
          askDelete(item);
        }}
        onOpenChange={(open) => setSheet((current) => ({ ...current, open }))}
        onSave={(item) => {
          const isNew = !sheet.item;
          actions.upsertPriceBookItem(item);
          if (isNew) notify.success("Item added", `${item.name} is in your ${entry.module.name} price book.`);
          else markSaved();
        }}
        open={sheet.open}
      />
      <AdjustPricesSheet
        items={filtered}
        key={`adjust-${adjust.session}`}
        onApply={(changed, summary) => {
          for (const item of changed) actions.upsertPriceBookItem(item);
          notify.success(summary, scopeLabel);
        }}
        onOpenChange={(open) => setAdjust((current) => ({ ...current, open }))}
        open={adjust.open}
        scopeLabel={scopeLabel}
      />
      <ConfirmDialog
        confirmLabel="Delete item"
        description={`${deleting.item?.name ?? "This item"} comes off your price book. Estimates and templates that already include it keep their lines.`}
        destructive
        onConfirm={() => {
          const { item } = deleting;
          if (!item) return;
          actions.removePriceBookItem(item.id);
          notify.success("Item deleted", item.name);
        }}
        onOpenChange={(open) => setDeleting((current) => ({ ...current, open }))}
        open={deleting.open}
        title="Delete this item?"
      />
    </TabBody>
  );
}

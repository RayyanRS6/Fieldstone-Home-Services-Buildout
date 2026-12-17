import { BookOpenIcon, SearchXIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { Money } from "@/components/shared/money";
import { ResponsiveSheet } from "@/components/shared/responsive-sheet";
import { SearchInput } from "@/components/shared/toolbar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { LINE_ITEM_KIND } from "@/data/labels";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useCatalog } from "@/store";
import type { ModuleId, PriceBookItem } from "@/types";

interface Group {
  label: string;
  items: PriceBookItem[];
}

/** Price-book order, sectioned by the item's own group ("Equipment", "Tile", "Labor"). */
function groupItems(items: PriceBookItem[]): Group[] {
  const groups = new Map<string, PriceBookItem[]>();
  for (const item of items) {
    const group = groups.get(item.group);
    if (group) group.push(item);
    else groups.set(item.group, [item]);
  }
  return Array.from(groups, ([label, groupItems]) => ({ label, items: groupItems }));
}

function matches(item: PriceBookItem, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const haystack = `${item.name} ${item.description ?? ""} ${item.group} ${LINE_ITEM_KIND[item.kind]}`.toLowerCase();
  return needle.split(/\s+/).every((word) => haystack.includes(word));
}

export interface PriceBookSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  moduleId: ModuleId | undefined;
  /** Names already on the estimate, marked "On the estimate" in the list. */
  usedNames: ReadonlySet<string>;
  onAdd: (items: PriceBookItem[]) => void;
}

/**
 * Tick several items of the company's in-scope price book and add them in one
 * go. Only active items of the chosen trade are offered.
 */
export function PriceBookSheet({ open, onOpenChange, moduleId, usedNames, onAdd }: PriceBookSheetProps): ReactElement {
  const catalog = useCatalog();
  const entry = moduleId ? catalog.byModule[moduleId] : undefined;
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string[]>([]);

  const items = useMemo(() => (entry?.priceBook ?? []).filter((item) => item.active), [entry]);
  const groups = useMemo(() => groupItems(items.filter((item) => matches(item, query))), [items, query]);

  const close = (): void => {
    onOpenChange(false);
    setQuery("");
    setPicked([]);
  };

  const toggle = (itemId: string, checked: boolean): void =>
    setPicked((current) => (checked ? [...current, itemId] : current.filter((id) => id !== itemId)));

  const add = (): void => {
    const byId = new Map(items.map((item) => [item.id, item]));
    onAdd(picked.flatMap((id) => byId.get(id) ?? []));
    close();
  };

  return (
    <ResponsiveSheet
      className="flex flex-col gap-5"
      description={
        entry
          ? `${entry.module.name} · ${plural(items.length, "item")}${entry.scoped ? ` for ${entry.granted.map((c) => c.name.toLowerCase()).join(", ")}` : ""}`
          : undefined
      }
      footer={
        <>
          <Button onClick={close} variant="outline">
            Cancel
          </Button>
          <Button disabled={picked.length === 0} onClick={add}>
            {picked.length > 0 ? `Add ${plural(picked.length, "item")}` : "Add items"}
          </Button>
        </>
      }
      onOpenChange={(next) => {
        if (next) onOpenChange(true);
        else close();
      }}
      open={open}
      title="Add from the price book"
    >
      <SearchInput className="w-full sm:w-full" onChange={setQuery} placeholder="Search items, groups or descriptions" value={query} />
      {items.length === 0 ? (
        <EmptyState
          compact
          description="Add the services and materials you sell in Settings › Price book, and they’ll show up here."
          icon={BookOpenIcon}
          title="No price-book items yet"
        />
      ) : groups.length === 0 ? (
        <EmptyState compact description="Try a shorter search or another word." icon={SearchXIcon} title="Nothing matches" />
      ) : (
        groups.map((group) => (
          <section aria-label={group.label} className="flex flex-col gap-1" key={group.label}>
            <h3 className="px-2 font-medium text-muted-foreground text-xs">{group.label}</h3>
            <ul className="flex flex-col">
              {group.items.map((item) => {
                const checked = picked.includes(item.id);
                const used = usedNames.has(item.name);
                return (
                  <li key={item.id}>
                    <label
                      className={cn(
                        "flex min-h-13 cursor-pointer items-center gap-3 rounded-lg px-2 py-2 transition-colors duration-150 hover:bg-accent/60",
                        checked && "bg-accent/60",
                      )}
                    >
                      <Checkbox checked={checked} onCheckedChange={(next) => toggle(item.id, next)} />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate font-medium text-sm leading-5">{item.name}</span>
                        <span className="truncate text-muted-foreground text-xs leading-4">
                          {used ? "On the estimate · " : ""}
                          {item.description ?? LINE_ITEM_KIND[item.kind]}
                        </span>
                      </span>
                      <span className="shrink-0 text-end text-xs">
                        <Money
                          className="font-medium text-foreground text-sm"
                          cents={!Number.isInteger(item.unitPrice)}
                          value={item.unitPrice}
                        />
                        <span className="text-muted-foreground"> / {item.unit}</span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </ResponsiveSheet>
  );
}

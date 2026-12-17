import { CopyIcon, EllipsisIcon, PencilIcon, SearchXIcon, Trash2Icon } from "lucide-react";
import { type ReactElement, type ReactNode, useMemo } from "react";
import { type DataTableColumn, DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { MENU_POPUP } from "@/components/shell/menu-motion";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { LINE_ITEM_KIND } from "@/data/labels";
import type { CatalogCategory } from "@/lib/catalog";
import { money } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PriceBookItem } from "@/types";
import { InlineMoney } from "./inline-money";
import { marginClass, marginLabel, marginOf, usedForLabel } from "./price-book-utils";

export interface PriceBookRowActions {
  onChange: (item: PriceBookItem) => void;
  onEdit: (item: PriceBookItem) => void;
  onDuplicate: (item: PriceBookItem) => void;
  onDelete: (item: PriceBookItem) => void;
}

interface PriceBookTableProps extends PriceBookRowActions {
  items: PriceBookItem[];
  /** The module's granted categories, for "Used for" labels — never names a category the company was not given. */
  categories: CatalogCategory[];
  empty: ReactNode;
}

function RowMenu({ item, onEdit, onDuplicate, onDelete }: { item: PriceBookItem } & Omit<PriceBookRowActions, "onChange">): ReactElement {
  return (
    <Menu>
      <Tooltip>
        <TooltipTrigger
          render={
            <MenuTrigger
              render={<Button aria-label={`Actions for ${item.name}`} size="icon-sm" variant="ghost" />}
            />
          }
        >
          <EllipsisIcon aria-hidden="true" />
        </TooltipTrigger>
        <TooltipPopup>Item actions</TooltipPopup>
      </Tooltip>
      <MenuPopup align="end" className={cn("min-w-40", MENU_POPUP)}>
        <MenuItem onClick={() => onEdit(item)}>
          <PencilIcon aria-hidden="true" />
          Edit details
        </MenuItem>
        <MenuItem onClick={() => onDuplicate(item)}>
          <CopyIcon aria-hidden="true" />
          Duplicate
        </MenuItem>
        <MenuSeparator />
        <MenuItem onClick={() => onDelete(item)} variant="destructive">
          <Trash2Icon aria-hidden="true" />
          Delete
        </MenuItem>
      </MenuPopup>
    </Menu>
  );
}

/**
 * "Fixtures · Materials · Bathroom remodels". The kind is left out when the group already says it,
 * and the service when the company has a single service line in this trade or the group already names it
 * ("Water heaters · Equipment", not "… · Water heaters" twice).
 */
function metaLine(item: PriceBookItem, categories: CatalogCategory[]): string {
  const kind = LINE_ITEM_KIND[item.kind];
  const usedFor = categories.length > 1 ? usedForLabel(item, categories) : undefined;
  const parts = [
    item.group,
    kind.toLowerCase() === item.group.toLowerCase() ? undefined : kind,
    usedFor?.toLowerCase() === item.group.toLowerCase() ? undefined : usedFor,
  ];
  return parts.filter(Boolean).join(" · ");
}

function ActiveSwitch({ item, onChange }: { item: PriceBookItem; onChange: (item: PriceBookItem) => void }): ReactElement {
  return (
    <Switch
      aria-label={`Offer ${item.name} on new estimates`}
      checked={item.active}
      onCheckedChange={(active) => onChange({ ...item, active })}
    />
  );
}

/** Phones: one tappable row per item (it opens the editor), with the switch kept to hand. */
function MobileRow({ item, categories, onChange }: { item: PriceBookItem; categories: CatalogCategory[]; onChange: (item: PriceBookItem) => void }): ReactElement {
  const margin = marginOf(item);
  return (
    <div className="flex min-w-0 items-center gap-3">
      <div className={cn("min-w-0 flex-1", !item.active && "opacity-56")}>
        <div className="truncate font-medium text-sm">{item.name}</div>
        <div className="truncate text-muted-foreground text-xs">{metaLine(item, categories)}</div>
        <div className="mt-1 flex items-baseline gap-2 text-xs">
          <span className="nums font-medium text-foreground text-sm">{money(item.unitPrice, { cents: true })}</span>
          <span className="text-muted-foreground">/ {item.unit}</span>
          <span className={cn("nums ms-auto", marginClass(margin))}>{marginLabel(margin)} margin</span>
        </div>
      </div>
      <div className="shrink-0" data-row-click="ignore">
        <ActiveSwitch item={item} onChange={onChange} />
      </div>
    </div>
  );
}

export function PriceBookTable({ items, categories, empty, onChange, onEdit, onDuplicate, onDelete }: PriceBookTableProps): ReactElement {
  const columns = useMemo<DataTableColumn<PriceBookItem>[]>(
    () => [
      {
        id: "item",
        header: "Item",
        // Group first, so the default order reads like a printed price book.
        sortValue: (item) => `${item.group}\u0000${item.name}`,
        className: "w-full min-w-52 max-w-0",
        cell: (item) => (
          <div className={cn("min-w-0", !item.active && "opacity-56")}>
            <div className="truncate font-medium">{item.name}</div>
            <div className="truncate text-muted-foreground text-xs">{metaLine(item, categories)}</div>
          </div>
        ),
      },
      {
        id: "price",
        // Left-aligned like the amounts inside the inputs, so the header sits over the field.
        header: "Price",
        sortValue: (item) => item.unitPrice,
        cell: (item) => (
          <div className="flex items-center gap-1.5">
            <InlineMoney
              label={`Price of ${item.name}`}
              onCommit={(unitPrice) => onChange({ ...item, unitPrice })}
              value={item.unitPrice}
            />
            <span className="w-10 truncate text-start text-muted-foreground text-xs">/ {item.unit}</span>
          </div>
        ),
      },
      {
        id: "cost",
        header: "Cost",
        // Sized to the card, not the window: the settings nav takes room on wide screens too.
        className: "@max-[46rem]:hidden",
        sortValue: (item) => item.unitCost,
        cell: (item) => (
          <InlineMoney
            label={`Cost of ${item.name}`}
            onCommit={(unitCost) => onChange({ ...item, unitCost })}
            value={item.unitCost}
          />
        ),
      },
      {
        id: "margin",
        header: "Margin",
        align: "right",
        sortValue: (item) => marginOf(item) ?? -1,
        cell: (item) => {
          const margin = marginOf(item);
          return <span className={cn("nums font-medium", marginClass(margin))}>{marginLabel(margin)}</span>;
        },
      },
      {
        id: "active",
        header: "Active",
        align: "center",
        cell: (item) => <ActiveSwitch item={item} onChange={onChange} />,
      },
      {
        id: "actions",
        header: <span className="sr-only">Actions</span>,
        align: "right",
        className: "w-12",
        cell: (item) => <RowMenu item={item} onDelete={onDelete} onDuplicate={onDuplicate} onEdit={onEdit} />,
      },
    ],
    [categories, onChange, onEdit, onDuplicate, onDelete],
  );

  return (
    <div className="@container min-w-0">
      <DataTable
        columns={columns}
        empty={empty}
        getRowId={(item) => item.id}
        initialSort={{ id: "item" }}
        mobileCard={(item) => <MobileRow categories={categories} item={item} onChange={onChange} />}
        onRowClick={onEdit}
        rows={items}
      />
    </div>
  );
}

/** Shown when filters hide every item. */
export function NoMatchingItems({ onClear }: { onClear: () => void }): ReactElement {
  return (
    <EmptyState
      action={
        <Button onClick={onClear} size="sm" variant="outline">
          Clear filters
        </Button>
      }
      compact
      description="No item matches this search and these filters."
      icon={SearchXIcon}
      title="Nothing found"
    />
  );
}

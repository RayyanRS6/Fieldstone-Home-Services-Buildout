import { InfoIcon } from "lucide-react";
import { type ReactElement, useMemo } from "react";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { SectionCard } from "@/components/shared/section-card";
import { StatStrip } from "@/components/shared/stat-card";
import { ToneBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { LINE_ITEM_KIND, type Tone } from "@/data/labels";
import { money, number, percent, plural } from "@/lib/format";
import type { IndustryModule, PriceBookItem } from "@/types";

function margin(item: Pick<PriceBookItem, "unitPrice" | "unitCost">): number {
  return item.unitPrice > 0 ? (item.unitPrice - item.unitCost) / item.unitPrice : 0;
}

/** Healthy from 50%, thin under 30%. */
function marginTone(value: number): Tone {
  if (value >= 0.5) return "success";
  if (value < 0.3) return "warning";
  return "neutral";
}

/** Prices print whole dollars unless they carry cents ($4.25 per sq ft). */
function price(value: number): string {
  return money(value, { cents: !Number.isInteger(value) });
}

function UsedFor({ item, categoryNames }: { item: PriceBookItem; categoryNames: Map<string, string> }): ReactElement {
  const names = (item.categoryIds ?? []).map((id) => categoryNames.get(id) ?? id);
  if (names.length === 0) return <span className="text-muted-foreground">All services</span>;
  const [first, ...rest] = names;
  return (
    <span className="flex min-w-0 items-center gap-1">
      {/* The badge's own `shrink-0` would push a long name over the Unit column: let it shrink and truncate. */}
      <Badge className="min-w-0 shrink font-normal" title={first} variant="secondary">
        <span className="truncate">{first}</span>
      </Badge>
      {rest.length > 0 && (
        <Tooltip>
          <TooltipTrigger
            render={
              <Badge
                aria-label={`${rest.length} more: ${rest.join(", ")}`}
                className="nums font-normal"
                render={<button type="button" />}
                variant="outline"
              />
            }
          >
            +{rest.length}
          </TooltipTrigger>
          <TooltipPopup>{rest.join(", ")}</TooltipPopup>
        </Tooltip>
      )}
    </span>
  );
}

function GroupCard({
  group,
  items,
  categoryNames,
}: {
  group: string;
  items: PriceBookItem[];
  categoryNames: Map<string, string>;
}): ReactElement {
  const average = items.reduce((total, item) => total + margin(item), 0) / Math.max(items.length, 1);

  // Every group is its own table, so every column has a share of the width (100% in all): the groups line up as one list.
  const columns = useMemo<DataTableColumn<PriceBookItem>[]>(
    () => [
      {
        id: "item",
        header: "Item",
        cell: (item) => (
          <div className="min-w-0">
            <div className="truncate font-medium" title={item.name}>
              {item.name}
            </div>
            {item.description && (
              <div className="line-clamp-2 whitespace-normal text-pretty text-muted-foreground text-xs">{item.description}</div>
            )}
          </div>
        ),
        sortValue: (item) => item.name,
        className: "max-w-0 w-[35%]",
      },
      {
        id: "kind",
        header: "Kind",
        cell: (item) => <span className="text-muted-foreground">{LINE_ITEM_KIND[item.kind]}</span>,
        sortValue: (item) => LINE_ITEM_KIND[item.kind],
        hideBelow: "xl",
        // 12% at least: under it a group's longest kind label outgrows its share and that table drifts from the others.
        className: "w-[12%]",
      },
      {
        id: "used",
        header: "Used for",
        cell: (item) => <UsedFor categoryNames={categoryNames} item={item} />,
        hideBelow: "xl",
        className: "max-w-0 w-[22%]",
      },
      {
        id: "unit",
        header: "Unit",
        cell: (item) => <span className="text-muted-foreground">{item.unit}</span>,
        hideBelow: "lg",
        className: "w-[7%]",
      },
      {
        id: "price",
        header: "Price",
        cell: (item) => <span className="nums font-medium">{price(item.unitPrice)}</span>,
        sortValue: (item) => item.unitPrice,
        align: "right",
        className: "w-[8%]",
      },
      {
        id: "cost",
        header: "Cost",
        cell: (item) => <span className="nums text-muted-foreground">{price(item.unitCost)}</span>,
        sortValue: (item) => item.unitCost,
        align: "right",
        hideBelow: "md",
        className: "w-[8%]",
      },
      {
        id: "margin",
        header: "Margin",
        cell: (item) => (
          <ToneBadge className="nums" tone={marginTone(margin(item))}>
            {percent(margin(item))}
          </ToneBadge>
        ),
        sortValue: (item) => margin(item),
        align: "right",
        className: "w-[8%]",
      },
    ],
    [categoryNames],
  );

  return (
    <SectionCard
      action={
        <span className="nums text-muted-foreground text-xs">
          {plural(items.length, "item")} · {percent(average)} avg. margin
        </span>
      }
      flush
      title={group}
    >
      <DataTable
        columns={columns}
        getRowId={(item) => item.id}
        mobileCard={(item) => (
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="font-medium text-sm">{item.name}</div>
              <div className="text-muted-foreground text-xs">
                {LINE_ITEM_KIND[item.kind]} · per {item.unit} · cost {price(item.unitCost)}
              </div>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <span className="nums font-medium text-sm">{price(item.unitPrice)}</span>
              <ToneBadge className="nums" size="sm" tone={marginTone(margin(item))}>
                {percent(margin(item))}
              </ToneBadge>
            </div>
          </div>
        )}
        rows={items}
      />
    </SectionCard>
  );
}

/** The module's default price book, read-only and grouped as it is in a company's own copy. */
export function PriceBookTab({ module: mod }: { module: IndustryModule }): ReactElement {
  const { groups, average, general } = useMemo(() => {
    const byGroup = new Map<string, PriceBookItem[]>();
    for (const item of mod.priceBook) byGroup.set(item.group, [...(byGroup.get(item.group) ?? []), item]);
    const total = mod.priceBook.reduce((sum, item) => sum + margin(item), 0);
    return {
      groups: [...byGroup.entries()],
      average: mod.priceBook.length > 0 ? total / mod.priceBook.length : 0,
      general: mod.priceBook.filter((item) => !item.categoryIds || item.categoryIds.length === 0).length,
    };
  }, [mod.priceBook]);

  const categoryNames = useMemo(
    () => new Map(mod.serviceCategories.map((category) => [category.id, category.name])),
    [mod.serviceCategories],
  );

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <StatStrip
        items={[
          { label: "Items", value: number(mod.priceBook.length), hint: `In ${plural(groups.length, "group")}` },
          { label: "Average margin", value: percent(average), hint: "Price against cost, per unit" },
          {
            label: "General items",
            value: number(general),
            hint: "Labor rates, permits and fees every job can use",
          },
        ]}
      />
      <p className="flex items-start gap-2.5 text-pretty text-muted-foreground text-sm">
        <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        The default price book, read-only. Every company that runs {mod.name} gets its own copy when the module is
        activated, and sets its own prices, costs and items from there.
      </p>
      {groups.map(([group, items]) => (
        <GroupCard categoryNames={categoryNames} group={group} items={items} key={group} />
      ))}
    </div>
  );
}

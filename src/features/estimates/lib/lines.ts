/**
 * Line-item helpers shared by the builder, the summary and the proposal. All
 * money math stays in `@/lib/estimate` — this file only shapes the lines.
 */
import { LINE_ITEM_KIND } from "@/data/labels";
import { estimateTotals, lineTotal } from "@/lib/estimate";
import { money } from "@/lib/format";
import { uid } from "@/lib/id";
import type { EstimateLineItem, EstimateTemplate, LineItemKind, PriceBookItem } from "@/types";

/** The order kinds are listed in everywhere: builder, summary and proposal. */
export const KIND_ORDER: readonly LineItemKind[] = ["labor", "material", "equipment", "permit", "other"];

/** Lines written by hand get ids "custom_…", so their assumed cost can follow their price. */
const CUSTOM_ID = "custom";

/**
 * What a hand-written line is assumed to cost the business, as a share of its
 * price. Price-book lines carry their real cost; a custom line has none, and
 * a cost of $0 would report a 100% margin.
 */
export const CUSTOM_COST_RATIO = 0.6;

const CUSTOM_UNIT: Record<LineItemKind, string> = {
  labor: "hr",
  material: "ea",
  equipment: "ea",
  permit: "ea",
  other: "ea",
};

const qtyFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

/** "2" · "1.5" · "1,850" — quantities keep their fractions (`number()` rounds to whole units). */
function formatQty(qty: number): string {
  return qtyFormat.format(qty);
}

/** Money on paper (the proposal, the summary): always with cents, so a column of amounts lines up. */
export function paperMoney(value: number): string {
  return money(value, { cents: true });
}

/** "2 hr × $125" — how a line's amount is reached. */
export function lineRate(line: Pick<EstimateLineItem, "qty" | "unit" | "unitPrice">): string {
  return `${formatQty(line.qty)} ${line.unit} × ${money(line.unitPrice, { cents: !Number.isInteger(line.unitPrice) })}`;
}

export function isCustomLine(line: Pick<EstimateLineItem, "id">): boolean {
  return line.id.startsWith(`${CUSTOM_ID}_`);
}

export function lineFromPriceBook(item: PriceBookItem): EstimateLineItem {
  return {
    id: uid("li"),
    kind: item.kind,
    name: item.name,
    description: item.description,
    qty: 1,
    unit: item.unit,
    unitPrice: item.unitPrice,
    unitCost: item.unitCost,
  };
}

export function customLine(kind: LineItemKind): EstimateLineItem {
  return { id: uid(CUSTOM_ID), kind, name: "", qty: 1, unit: CUSTOM_UNIT[kind], unitPrice: 0, unitCost: 0 };
}

/** A template's rows with fresh ids, ready to edit. */
export function linesFromTemplate(template: Pick<EstimateTemplate, "lineItems">): EstimateLineItem[] {
  return template.lineItems.map((line) => ({ ...line, id: uid("li") }));
}

/** A template's typical price before tax: its required lines, as `estimateTotals` adds them up. */
export function templateTotal(template: Pick<EstimateTemplate, "id" | "lineItems">): number {
  const lineItems = template.lineItems.map((line, index) => ({ ...line, id: `${template.id}-${index}` }));
  return estimateTotals({ lineItems, discount: 0, taxRate: 0 }).total;
}

/** Copies of saved lines with fresh ids (duplicating an estimate). */
export function copyLines(lines: EstimateLineItem[]): EstimateLineItem[] {
  return lines.map((line) => ({ ...line, id: uid(isCustomLine(line) ? CUSTOM_ID : "li") }));
}

/** Apply an edit to one line; a custom line's assumed cost follows its price. */
export function editLine(line: EstimateLineItem, changes: Partial<Omit<EstimateLineItem, "id">>): EstimateLineItem {
  const next = { ...line, ...changes };
  if (changes.unitPrice !== undefined && isCustomLine(line)) {
    next.unitCost = Math.round(changes.unitPrice * CUSTOM_COST_RATIO * 100) / 100;
  }
  return next;
}

export interface KindGroup {
  kind: LineItemKind;
  label: string;
  lines: EstimateLineItem[];
  /** Customer price of the group's required lines (optional add-ons are not in it). */
  subtotal: number;
}

/** Lines grouped by kind in `KIND_ORDER`, keeping their order inside a group. Empty groups are left out. */
export function groupByKind(lines: EstimateLineItem[]): KindGroup[] {
  return KIND_ORDER.flatMap((kind) => {
    const inKind = lines.filter((line) => line.kind === kind);
    if (inKind.length === 0) return [];
    const subtotal = inKind.reduce((sum, line) => (line.optional ? sum : sum + lineTotal(line)), 0);
    return [{ kind, label: LINE_ITEM_KIND[kind], lines: inKind, subtotal }];
  });
}

/** Optional add-ons: what the customer can choose to add. */
export function optionalLines(lines: EstimateLineItem[]): EstimateLineItem[] {
  return lines.filter((line) => line.optional);
}

export function optionalTotal(lines: EstimateLineItem[]): number {
  return lines.reduce((sum, line) => (line.optional ? sum + lineTotal(line) : sum), 0);
}

/**
 * Move a line to another line's place inside its kind group. Lines of other
 * kinds keep their positions in the array.
 */
export function moveWithinKind(lines: EstimateLineItem[], activeId: string, overId: string): EstimateLineItem[] {
  const active = lines.find((line) => line.id === activeId);
  if (!active) return lines;
  const group = lines.filter((line) => line.kind === active.kind);
  const from = group.findIndex((line) => line.id === activeId);
  const to = group.findIndex((line) => line.id === overId);
  if (from < 0 || to < 0 || from === to) return lines;
  // Moved by hand rather than with dnd-kit's arrayMove: the proposal and the estimate page read this file too,
  // and should not load the drag-and-drop library.
  const reordered = group.filter((line) => line.id !== activeId);
  reordered.splice(to, 0, active);
  let next = 0;
  return lines.map((line) => {
    if (line.kind !== active.kind) return line;
    const moved = reordered[next];
    next += 1;
    return moved ?? line;
  });
}

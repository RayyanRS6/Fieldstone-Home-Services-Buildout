import type { EstimateLineItem, EstimateTemplate, LineItemKind, PriceBookItem } from "@/types";

export type TemplateLine = Omit<EstimateLineItem, "id">;

/** A line while it is being edited: quantities stay text until saved, amounts may be blank. */
export interface DraftLine {
  key: string;
  kind: LineItemKind;
  name: string;
  description?: string;
  qty: string;
  unit: string;
  unitPrice: number | undefined;
  unitCost: number | undefined;
  optional: boolean;
}

let lineSeq = 0;
export const lineKey = (): string => `line-${(lineSeq += 1)}`;

export function draftLine(line: TemplateLine): DraftLine {
  return {
    key: lineKey(),
    kind: line.kind,
    name: line.name,
    description: line.description,
    qty: String(line.qty),
    unit: line.unit,
    unitPrice: line.unitPrice,
    unitCost: line.unitCost,
    optional: line.optional ?? false,
  };
}

export function blankLine(): DraftLine {
  return { key: lineKey(), kind: "labor", name: "", qty: "1", unit: "ea", unitPrice: undefined, unitCost: undefined, optional: false };
}

export function lineFromItem(item: PriceBookItem): DraftLine {
  return {
    key: lineKey(),
    kind: item.kind,
    name: item.name,
    description: item.description,
    qty: "1",
    unit: item.unit,
    unitPrice: item.unitPrice,
    unitCost: item.unitCost,
    optional: false,
  };
}

/** "1,5" or "" are not quantities; "1.5" is. */
export function parseQty(text: string): number | undefined {
  const value = Number(text.trim());
  return text.trim() !== "" && Number.isFinite(value) ? value : undefined;
}

export function toTemplateLine(line: DraftLine): TemplateLine {
  return {
    kind: line.kind,
    name: line.name.trim(),
    ...(line.description ? { description: line.description } : {}),
    qty: parseQty(line.qty) ?? 0,
    unit: line.unit.trim() || "ea",
    unitPrice: line.unitPrice ?? 0,
    unitCost: line.unitCost ?? 0,
    ...(line.optional ? { optional: true } : {}),
  };
}

export interface LineTotals {
  /** Customer price of the lines that are not optional. */
  subtotal: number;
  cost: number;
  /** Optional add-ons, outside the subtotal. */
  optional: number;
  margin: number | undefined;
}

export function lineTotals(lines: { qty: number; unitPrice: number; unitCost: number; optional?: boolean }[]): LineTotals {
  let subtotal = 0;
  let cost = 0;
  let optional = 0;
  for (const line of lines) {
    const amount = line.qty * line.unitPrice;
    if (line.optional) optional += amount;
    else {
      subtotal += amount;
      cost += line.qty * line.unitCost;
    }
  }
  return { subtotal, cost, optional, margin: subtotal > 0 ? (subtotal - cost) / subtotal : undefined };
}

/** Price-book items by name, so template lines can be priced from today's book. */
export function priceIndex(priceBook: PriceBookItem[]): Map<string, PriceBookItem> {
  return new Map(priceBook.map((item) => [item.name.trim().toLowerCase(), item]));
}

/** A template line at today's price-book price when the book has the same item, else at its own price. */
export function currentLine(line: TemplateLine, index: Map<string, PriceBookItem>): TemplateLine {
  const item = index.get(line.name.trim().toLowerCase());
  return item ? { ...line, unitPrice: item.unitPrice, unitCost: item.unitCost } : line;
}

export interface TemplateSummary extends LineTotals {
  lines: number;
  /** Lines whose saved price differs from today's price book. */
  drifted: number;
}

export function summarizeTemplate(template: EstimateTemplate, index: Map<string, PriceBookItem>): TemplateSummary {
  const current = template.lineItems.map((line) => currentLine(line, index));
  const drifted = template.lineItems.filter((line, i) => line.unitPrice !== current[i].unitPrice).length;
  return { ...lineTotals(current), lines: template.lineItems.length, drifted };
}

export function newTemplateId(companyId: string): string {
  return `${companyId}_tpl_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

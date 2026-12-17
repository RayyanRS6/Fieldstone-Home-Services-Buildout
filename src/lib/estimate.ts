import type { Estimate, EstimateLineItem, LineItemKind } from "@/types";

export interface EstimateTotals {
  /** Sum of non-optional line items at customer price. */
  subtotal: number;
  /** Sum of non-optional line items at cost. */
  cost: number;
  discount: number;
  tax: number;
  total: number;
  /** Gross profit before tax: subtotal − discount − cost. */
  profit: number;
  /** 0–1 gross margin. */
  margin: number;
  /** Customer price per line-item kind. */
  byKind: Record<LineItemKind, number>;
}

export function lineTotal(item: EstimateLineItem): number {
  return item.qty * item.unitPrice;
}

export function lineCost(item: EstimateLineItem): number {
  return item.qty * item.unitCost;
}

/** Totals for an estimate (or any line-item list + discount + tax rate). Optional items are excluded. */
export function estimateTotals(
  estimate: Pick<Estimate, "lineItems" | "discount" | "taxRate">,
): EstimateTotals {
  const byKind: Record<LineItemKind, number> = {
    labor: 0,
    material: 0,
    equipment: 0,
    permit: 0,
    other: 0,
  };
  let subtotal = 0;
  let cost = 0;
  for (const item of estimate.lineItems) {
    if (item.optional) continue;
    const price = lineTotal(item);
    subtotal += price;
    cost += lineCost(item);
    byKind[item.kind] += price;
  }
  const discount = Math.min(estimate.discount, subtotal);
  const taxable = subtotal - discount;
  const tax = Math.round(taxable * estimate.taxRate * 100) / 100;
  const total = taxable + tax;
  const profit = taxable - cost;
  const margin = taxable > 0 ? profit / taxable : 0;
  return { subtotal, cost, discount, tax, total, profit, margin, byKind };
}

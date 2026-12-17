import type { CatalogCategory } from "@/lib/catalog";
import { percent } from "@/lib/format";
import type { PriceBookItem } from "@/types";

/** Share of the price that is profit; undefined for a free item. */
export function marginOf(item: Pick<PriceBookItem, "unitPrice" | "unitCost">): number | undefined {
  return item.unitPrice > 0 ? (item.unitPrice - item.unitCost) / item.unitPrice : undefined;
}

/** Average margin of the priced items, each item counting once. Undefined when none has a price. */
export function averageMargin(items: Pick<PriceBookItem, "unitPrice" | "unitCost">[]): number | undefined {
  const margins = items.map(marginOf).filter((margin): margin is number => margin !== undefined);
  if (margins.length === 0) return undefined;
  return margins.reduce((sum, margin) => sum + margin, 0) / margins.length;
}

/** Text colour for a margin: healthy, ordinary, thin or under water. */
export function marginClass(margin: number | undefined): string {
  if (margin === undefined) return "text-muted-foreground";
  if (margin < 0) return "text-destructive-foreground";
  if (margin < 0.2) return "text-warning-foreground";
  if (margin >= 0.45) return "text-success-foreground";
  return "text-foreground";
}

export function marginLabel(margin: number | undefined): string {
  return margin === undefined ? "—" : percent(margin);
}

/** "All services" for a general item, else the categories it is used for ("Bathroom remodels +1"). */
export function usedForLabel(item: Pick<PriceBookItem, "categoryIds">, categories: CatalogCategory[]): string {
  const names = (item.categoryIds ?? [])
    .map((id) => categories.find((category) => category.id === id)?.name)
    .filter((name): name is string => name !== undefined);
  if (names.length === 0) return "All services";
  return names.length === 1 ? names[0] : `${names[0]} +${names.length - 1}`;
}

/** An id for an item the company adds itself, unique within its workspace. */
export function customItemId(companyId: string): string {
  return `${companyId}_custom_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Units the trades price in, offered as suggestions; the module's own units come first. */
export const COMMON_UNITS = ["ea", "hr", "sq ft", "lf", "sq", "lot", "day"] as const;

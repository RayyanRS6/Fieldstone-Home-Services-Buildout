import type { Catalog } from "@/lib/catalog";
import type { ModuleId } from "@/types";

export interface JobExample {
  /** A headline the company would really write, e.g. "Full system replacement, 3-ton". */
  title?: string;
  /** The opening sentence of a scope it would really send. */
  scope?: string;
}

/**
 * Examples for the builder's hints, taken from the company's own most-used
 * template in the chosen trade (else in the first trade that has one) — so a
 * bathroom-only remodeler is never shown a furnace or a water heater.
 */
export function jobExample(catalog: Catalog, moduleId: ModuleId | undefined): JobExample {
  const chosen = moduleId ? catalog.byModule[moduleId] : undefined;
  const entry = chosen?.templates.length ? chosen : catalog.modules.find((module) => module.templates.length > 0);
  const template = entry?.templates.toSorted((a, b) => b.usageCount - a.usageCount)[0];
  if (!template) return {};
  const firstSentence = template.scope.trim().split(/(?<=\.)\s/)[0]?.replace(/\.$/, "");
  return { title: template.name, scope: firstSentence ? `${firstSentence}…` : undefined };
}

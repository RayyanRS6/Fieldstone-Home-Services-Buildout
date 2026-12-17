/**
 * Pure read helpers for the platform admin's catalog, billing and audit
 * screens. Everything here derives from the module catalog, the plans and the
 * live company list — nothing is stored.
 */
import { MODULE_BY_ID } from "@/data/modules";
import { companyMrr, MODULE_ADDON_PRICE, PLAN_BY_ID } from "@/data/plans";
import { type CatalogCategory, describeScope, inScope, scopeOf } from "@/lib/catalog";
import type { AuditEvent, Company, IndustryModule, ModuleId } from "@/types";

/* ── Module catalog ────────────────────────────────────────────────────── */

export interface ModuleNumbers {
  categories: number;
  jobTypes: number;
  templates: number;
  calculatorServices: number;
  workflowStages: number;
  checklistItems: number;
  priceBookItems: number;
}

/** The size of a module's default catalog: what a company receives when it is activated. */
export function moduleNumbers(mod: IndustryModule): ModuleNumbers {
  return {
    categories: mod.serviceCategories.length,
    jobTypes: mod.serviceCategories.reduce((count, category) => count + category.jobTypes.length, 0),
    templates: mod.estimateTemplates.length,
    calculatorServices: mod.calculator?.services.length ?? 0,
    workflowStages: mod.workflow.length,
    checklistItems: mod.workflow.reduce((count, stage) => count + stage.checklist.length, 0),
    priceBookItems: mod.priceBook.length,
  };
}

/**
 * Companies that asked to hear when a coming-soon industry opens. Decorative:
 * the waitlist lives in the sales CRM, not in this prototype.
 */
export const WAITLIST: Partial<Record<ModuleId, number>> = {
  landscaping: 41,
  pest_control: 26,
  cleaning: 33,
  garage_door: 17,
  painting: 38,
};

/* ── Service scope ─────────────────────────────────────────────────────── */

/** The categories of a module a company was granted (all of them unless it is narrowed). */
export function grantedCategories(company: Pick<Company, "serviceScope">, mod: IndustryModule): CatalogCategory[] {
  return mod.serviceCategories
    .filter((category) => inScope(company, mod.id, category.id))
    .map((category) => ({ ...category, moduleId: mod.id }));
}

export interface ModuleScope {
  /** True when the platform narrowed the module to some of its categories. */
  scoped: boolean;
  granted: number;
  total: number;
  /** "All service lines" · "Bathroom remodels only" · "3 of 6 service lines" */
  label: string;
}

/** How much of a module a company has, in the catalog's own words. */
export function moduleScope(company: Pick<Company, "serviceScope">, mod: IndustryModule): ModuleScope {
  const scoped = scopeOf(company, mod.id) !== undefined;
  const granted = grantedCategories(company, mod);
  return {
    scoped,
    granted: granted.length,
    total: mod.serviceCategories.length,
    label: describeScope({ module: mod, scoped, granted }),
  };
}

/* ── Billing ───────────────────────────────────────────────────────────── */

/**
 * Modules a company pays for as add-ons — the ones `companyMrr` bills beyond
 * the plan's included count. The plan absorbs the priciest modules, so the
 * billed ones are the cheapest. Nothing is billed while suspended.
 */
export function billedAddOns(company: Pick<Company, "plan" | "modules" | "status">): ModuleId[] {
  if (company.status === "suspended") return [];
  const included = PLAN_BY_ID[company.plan].modulesIncluded;
  return [...new Set(company.modules)]
    .sort((a, b) => MODULE_ADDON_PRICE[b] - MODULE_ADDON_PRICE[a])
    .slice(included);
}

/** Monthly add-on revenue from one company. */
export function addOnMrr(company: Pick<Company, "plan" | "modules" | "status">): number {
  return billedAddOns(company).reduce((total, moduleId) => total + MODULE_ADDON_PRICE[moduleId], 0);
}

/** How a company's monthly bill changes if a module is switched on or off (0 while suspended). */
export function mrrChange(company: Pick<Company, "plan" | "modules" | "status">, moduleId: ModuleId): number {
  if (company.status === "suspended") return 0;
  const next = company.modules.includes(moduleId)
    ? company.modules.filter((id) => id !== moduleId)
    : [...company.modules, moduleId];
  return companyMrr(company.plan, next) - companyMrr(company.plan, company.modules);
}

/* ── Audit log ─────────────────────────────────────────────────────────── */

/**
 * The part of an audit target after the company name. Company entries read
 * "<Company name> · <detail>"; the company has its own column, so it is not repeated.
 */
export function auditDetail(event: Pick<AuditEvent, "target" | "companyId">): string {
  if (!event.companyId) return event.target;
  const detail = event.target.split(" · ").slice(1).join(" · ");
  return detail || event.target;
}

/**
 * When a company got a module: its latest "Module activated" entry in the audit log
 * (`usePlatformStore().auditEvents`, newest first — activations in this session included), or the day the account opened.
 */
export function moduleActivatedAt(
  company: Pick<Company, "id" | "createdAt">,
  moduleId: ModuleId,
  events: readonly AuditEvent[],
): string {
  const name = MODULE_BY_ID[moduleId].name;
  const event = events.find(
    (entry) => entry.companyId === company.id && entry.action === "Module activated" && auditDetail(entry) === name,
  );
  return event?.at ?? company.createdAt;
}

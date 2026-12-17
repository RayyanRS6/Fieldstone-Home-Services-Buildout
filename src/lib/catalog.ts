/**
 * What one company can actually sell: its activated industry modules, narrowed
 * to its service scope, with the company's own copies of the price book,
 * estimate templates and calculators filtered to match.
 *
 * Three things decide what a company sees:
 * - `company.modules`           modules the platform admin activated
 * - `company.serviceScope`      categories of a module the platform admin granted (absent = all of it)
 * - `settings.disabledServiceCategoryIds`  categories the company itself switched off
 *
 * Pure functions, so the store hooks (`useCatalog`), the data generator and
 * the checks all agree. UI reads this through `useCatalog()` / `useCatalogFor()`.
 */
import { MODULES } from "@/data/modules";
import type {
  CalculatorConfig,
  CalcService,
  Company,
  EstimateTemplate,
  IndustryModule,
  ModuleId,
  PriceBookItem,
  ServiceCategory,
  WorkflowStage,
  WorkspaceData,
} from "@/types";

/** A service category together with the module it belongs to. */
export interface CatalogCategory extends ServiceCategory {
  moduleId: ModuleId;
}

/** One activated module as this company has it. */
export interface ModuleCatalog {
  module: IndustryModule;
  /** True when the platform narrowed this module to some of its categories. */
  scoped: boolean;
  /** Categories the platform granted — the company may have switched some of them off. */
  granted: CatalogCategory[];
  /** Granted and switched on: what pickers, filters and the public estimator offer. */
  categories: CatalogCategory[];
  workflow: WorkflowStage[];
  /** The company's price-book items for this module that fall inside its scope. */
  priceBook: PriceBookItem[];
  /** The company's estimate templates for this module that fall inside its scope. */
  templates: EstimateTemplate[];
  /** The company's calculator for this module, with only the services it sells. Absent when none are left. */
  calculator?: CalculatorConfig;
}

export interface Catalog {
  /** Activated modules in catalog order. */
  modules: ModuleCatalog[];
  byModule: Partial<Record<ModuleId, ModuleCatalog>>;
  /** Every category the company sells, across modules. */
  categories: CatalogCategory[];
  priceBook: PriceBookItem[];
  templates: EstimateTemplate[];
  /** Calculators with at least one service the company sells (published or not — check `published`). */
  calculators: CalculatorConfig[];
}

type ScopedCompany = Pick<Company, "modules" | "serviceScope">;
type CatalogSource = Pick<WorkspaceData, "priceBook" | "estimateTemplates" | "calculators" | "settings">;

/** The categories of a module the platform granted this company, or `undefined` when it has the whole module. */
export function scopeOf(company: Pick<Company, "serviceScope">, moduleId: ModuleId): string[] | undefined {
  const scope = company.serviceScope?.[moduleId];
  return scope && scope.length > 0 ? scope : undefined;
}

/** Whether a service category is inside the company's scope for its module. */
export function inScope(company: Pick<Company, "serviceScope">, moduleId: ModuleId, categoryId: string): boolean {
  const scope = scopeOf(company, moduleId);
  return !scope || scope.includes(categoryId);
}

/** A price-book item is in scope when it is general to the trade or used by at least one granted category. */
export function priceBookItemInScope(company: Pick<Company, "serviceScope">, item: PriceBookItem): boolean {
  if (!item.categoryIds || item.categoryIds.length === 0) return true;
  return item.categoryIds.some((categoryId) => inScope(company, item.moduleId, categoryId));
}

/** A template is in scope when it is the company's own (no category) or quotes a granted category. */
export function templateInScope(company: Pick<Company, "serviceScope">, template: EstimateTemplate): boolean {
  return !template.categoryId || inScope(company, template.moduleId, template.categoryId);
}

/** A calculator service is in scope when it has no category or sells a granted one. */
export function calcServiceInScope(
  company: Pick<Company, "serviceScope">,
  moduleId: ModuleId,
  service: CalcService,
): boolean {
  return !service.categoryId || inScope(company, moduleId, service.categoryId);
}

/** A company's activated modules and what the platform granted of each — the part of the catalog that needs no workspace. */
export type ModuleScope = Pick<ModuleCatalog, "module" | "scoped" | "granted">;

/** The company's modules in catalog order with their granted categories (for `describeScope`), without its workspace. */
export function moduleScopes(company: ScopedCompany): ModuleScope[] {
  return MODULES.filter((mod) => company.modules.includes(mod.id)).map((mod) => ({
    module: mod,
    scoped: scopeOf(company, mod.id) !== undefined,
    granted: mod.serviceCategories
      .filter((category) => inScope(company, mod.id, category.id))
      .map((category) => ({ ...category, moduleId: mod.id })),
  }));
}

/**
 * Build the catalog for a company from its workspace. Every call returns new
 * arrays — components get a memoised copy from `useCatalog()`.
 */
export function catalogFor(company: ScopedCompany, ws: CatalogSource): Catalog {
  const switchedOff = new Set(ws.settings.disabledServiceCategoryIds);
  const modules: ModuleCatalog[] = [];

  for (const { module: mod, scoped, granted } of moduleScopes(company)) {
    const categories = granted.filter((category) => !switchedOff.has(category.id));
    const selling = new Set(categories.map((category) => category.id));

    const config = ws.calculators[mod.id];
    // The public calculator only offers what the company still sells: granted and not switched off.
    const services = config?.services.filter((service) => !service.categoryId || selling.has(service.categoryId)) ?? [];

    modules.push({
      module: mod,
      scoped,
      granted,
      categories,
      workflow: mod.workflow,
      priceBook: ws.priceBook.filter((item) => item.moduleId === mod.id && priceBookItemInScope(company, item)),
      templates: ws.estimateTemplates.filter(
        (template) => template.moduleId === mod.id && templateInScope(company, template),
      ),
      calculator:
        config && services.length > 0
          ? services.length === config.services.length
            ? config
            : { ...config, services }
          : undefined,
    });
  }

  return {
    modules,
    byModule: Object.fromEntries(modules.map((entry) => [entry.module.id, entry])),
    categories: modules.flatMap((entry) => entry.categories),
    priceBook: modules.flatMap((entry) => entry.priceBook),
    templates: modules.flatMap((entry) => entry.templates),
    calculators: modules.flatMap((entry) => (entry.calculator ? [entry.calculator] : [])),
  };
}

/** "Bathroom remodels" · "Bathroom remodels and Kitchen remodels" · "3 of 6 service lines" — how a narrowed module is described. */
export function describeScope(entry: Pick<ModuleCatalog, "module" | "scoped" | "granted">): string {
  if (!entry.scoped) return "All service lines";
  const names = entry.granted.map((category) => category.name);
  if (names.length === 0) return "No service lines";
  if (names.length === 1) return `${names[0]} only`;
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.length} of ${entry.module.serviceCategories.length} service lines`;
}

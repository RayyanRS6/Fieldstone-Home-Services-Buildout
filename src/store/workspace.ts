import { create } from "zustand";
import { SEED_COMPANIES } from "@/data/companies";
import { createEmptyWorkspace } from "@/data/empty-workspace";
import { buildTrades } from "@/data/gen/catalog";
import { metroFor } from "@/data/gen/geo";
import { generateWorkspaceAt } from "@/data/generate";
import type { Company, ModuleId, WorkspaceData } from "@/types";

/** The one "now" every seeded workspace hangs off, whenever it is first read. */
const BOOT = new Date();

/**
 * The seeded workspaces, each generated the first time it is read. A visit to
 * one company's workspace builds only that one (generating all nine up front
 * cost ~2.5 s of a throttled phone's main thread at boot); the admin console,
 * which reads every company, builds them all. A getter caches its result, so
 * the reference stays stable for zustand selectors.
 */
function lazySeedWorkspaces(): Record<string, WorkspaceData> {
  const record: Record<string, WorkspaceData> = {};
  for (const company of SEED_COMPANIES) {
    let built: WorkspaceData | undefined;
    Object.defineProperty(record, company.id, {
      configurable: true,
      enumerable: true,
      get: () => (built ??= generateWorkspaceAt(company, BOOT)),
    });
  }
  return record;
}

/** A copy of `byCompany` with one company's workspace set. Copies descriptors: a spread would build every lazy workspace. */
function withWorkspace(
  byCompany: Record<string, WorkspaceData>,
  companyId: string,
  ws: WorkspaceData,
): Record<string, WorkspaceData> {
  const next: Record<string, WorkspaceData> = Object.defineProperties({}, Object.getOwnPropertyDescriptors(byCompany));
  Object.defineProperty(next, companyId, { configurable: true, enumerable: true, value: ws, writable: true });
  return next;
}

/**
 * All per-company data, keyed by company id. In-memory only: a refresh resets
 * the demo to its seeded state.
 *
 * Don't call `patch` from features — use the domain actions in
 * `@/store/actions` (via `useWorkspaceActions()`), which also record the
 * GoHighLevel sync event, activity and toast.
 */
export interface WorkspaceState {
  /** Seeded workspaces are generated on first read; never spread this record (it would build them all). */
  byCompany: Record<string, WorkspaceData>;
  /** Create the workspace for a company added at runtime: empty, with only its owner and its own catalog copies. */
  ensure: (company: Company) => void;
  /** Shallow-merge the recipe's result into one company's workspace. */
  patch: (companyId: string, recipe: (ws: WorkspaceData) => Partial<WorkspaceData>) => void;
  /**
   * Give a company its own copy of a module's price book, estimate templates
   * and calculator — everything inside the company's service scope that it
   * does not have yet. Runs when a module is activated and when its scope is
   * widened; what the company already has (and may have edited) is left alone.
   */
  hydrateModule: (company: Company, moduleId: ModuleId) => void;
}

export const useWorkspaceStore = create<WorkspaceState>()((set, get) => ({
  byCompany: lazySeedWorkspaces(),

  ensure: (company) => {
    if (get().byCompany[company.id]) return;
    set((s) => ({ byCompany: withWorkspace(s.byCompany, company.id, createEmptyWorkspace(company)) }));
  },

  patch: (companyId, recipe) =>
    set((s) => {
      const ws = s.byCompany[companyId];
      if (!ws) return s;
      return { byCompany: withWorkspace(s.byCompany, companyId, { ...ws, ...recipe(ws) }) };
    }),

  hydrateModule: (company, moduleId) =>
    get().patch(company.id, (ws) => {
      // The same builder the seeded workspaces come from: company-prefixed ids, local prices, scope applied.
      const [trade] = buildTrades({ ...company, modules: [moduleId] }, metroFor(company), 0);
      if (!trade) return {};
      const next: Partial<WorkspaceData> = {};

      const ownedItems = new Set(ws.priceBook.map((item) => item.id));
      const newItems = trade.priceBook.filter((item) => !ownedItems.has(item.id));
      if (newItems.length > 0) next.priceBook = [...ws.priceBook, ...newItems];

      const ownedTemplates = new Set(ws.estimateTemplates.map((template) => template.id));
      const newTemplates = trade.templates.filter((template) => !ownedTemplates.has(template.id));
      if (newTemplates.length > 0) {
        next.estimateTemplates = [
          ...ws.estimateTemplates,
          ...newTemplates.map((template) => ({ ...template, usageCount: 0 })),
        ];
      }

      const current = ws.calculators[moduleId];
      if (trade.calculator && !current) {
        // A freshly activated calculator starts unpublished: the company reviews its prices before customers see it.
        next.calculators = { ...ws.calculators, [moduleId]: { ...trade.calculator, published: false } };
      } else if (trade.calculator && current) {
        const ownedServices = new Set(current.services.map((service) => service.id));
        const newServices = trade.calculator.services.filter((service) => !ownedServices.has(service.id));
        if (newServices.length > 0) {
          next.calculators = {
            ...ws.calculators,
            [moduleId]: { ...current, services: [...current.services, ...newServices] },
          };
        }
      }
      return next;
    }),
}));

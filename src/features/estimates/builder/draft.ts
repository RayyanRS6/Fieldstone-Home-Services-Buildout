/**
 * The estimate being built: a form draft held by the builder until it is
 * saved through the store. Pure helpers only.
 */
import { addDays, endOfDay, parseISO, startOfDay } from "date-fns";
import type { Lookups } from "@/store";
import type { Catalog } from "@/lib/catalog";
import type { Estimate, EstimateLineItem, ModuleId, WorkspaceSettings } from "@/types";

export interface EstimateDraft {
  customerId?: string;
  leadId?: string;
  title: string;
  moduleId?: ModuleId;
  /** The template the lines came from, if any. */
  templateId?: string;
  lineItems: EstimateLineItem[];
  discount: number;
  taxRate: number;
  validUntil: Date;
  scope: string;
  terms: string;
}

export function defaultTerms(validDays: number): string {
  return `50% deposit to schedule, balance due on completion. Pricing valid for ${validDays} days. Work is warrantied for 12 months from completion.`;
}

export function emptyDraft(settings: Pick<WorkspaceSettings, "taxRate" | "estimateValidDays">): EstimateDraft {
  return {
    title: "",
    lineItems: [],
    discount: 0,
    taxRate: settings.taxRate,
    validUntil: startOfDay(addDays(new Date(), settings.estimateValidDays)),
    scope: "",
    terms: defaultTerms(settings.estimateValidDays),
  };
}

function draftFromEstimate(estimate: Estimate): EstimateDraft {
  return {
    customerId: estimate.customerId,
    leadId: estimate.leadId,
    title: estimate.title,
    moduleId: estimate.moduleId,
    templateId: estimate.templateId,
    lineItems: estimate.lineItems,
    discount: estimate.discount,
    taxRate: estimate.taxRate,
    validUntil: startOfDay(parseISO(estimate.validUntil)),
    scope: estimate.scope,
    terms: estimate.terms,
  };
}

/** Where the builder starts: blank, or from a deep link (`?lead=`, `?customer=`, `?edit=`). */
export interface BuilderSeed {
  /** Changes when a new deep link arrives, so the form starts over. */
  key: number;
  draft: EstimateDraft;
  /** Editing this saved draft: saving updates it instead of creating one. */
  editing?: Pick<Estimate, "id" | "number" | "origin">;
  /** `?edit=` pointed at an estimate that is no longer a draft. */
  locked?: Estimate;
  /** The linked lead's service category (a NAME), to suggest templates. */
  serviceCategory?: string;
}

export interface BuilderLink {
  leadId?: string;
  customerId?: string;
  editId?: string;
}

export function seedFrom(
  link: BuilderLink,
  lookups: Pick<Lookups, "lead" | "customer" | "estimate">,
  settings: Pick<WorkspaceSettings, "taxRate" | "estimateValidDays">,
  catalog: Pick<Catalog, "byModule" | "modules">,
  key: number,
): BuilderSeed {
  // A one-trade company has nothing to choose.
  const blank: EstimateDraft = {
    ...emptyDraft(settings),
    moduleId: catalog.modules.length === 1 ? catalog.modules[0]?.module.id : undefined,
  };

  if (link.editId) {
    const estimate = lookups.estimate(link.editId);
    if (estimate?.status === "draft") {
      return {
        key,
        draft: draftFromEstimate(estimate),
        editing: { id: estimate.id, number: estimate.number, origin: estimate.origin },
        serviceCategory: lookups.lead(estimate.leadId)?.serviceCategory,
      };
    }
    if (estimate) return { key, draft: blank, locked: estimate };
  }

  const lead = lookups.lead(link.leadId);
  if (lead) {
    return {
      key,
      draft: {
        ...blank,
        customerId: lead.customerId,
        leadId: lead.id,
        title: lead.title,
        moduleId: catalog.byModule[lead.moduleId] ? lead.moduleId : blank.moduleId,
      },
      serviceCategory: lead.serviceCategory,
    };
  }

  const customer = lookups.customer(link.customerId);
  return { key, draft: customer ? { ...blank, customerId: customer.id } : blank };
}

/** The ISO `validUntil` to store: the end of the chosen day. */
export function validUntilIso(day: Date): string {
  return endOfDay(day).toISOString();
}

/* ── validation ─────────────────────────────────────────────────────────── */

export interface DraftErrors {
  customer?: string;
  module?: string;
  lines?: string;
  /** Lines without a name. */
  unnamed: ReadonlySet<string>;
}

export function validateDraft(draft: EstimateDraft): DraftErrors {
  const unnamed = new Set(draft.lineItems.filter((line) => line.name.trim() === "").map((line) => line.id));
  return {
    customer: draft.customerId ? undefined : "Choose who this estimate is for.",
    module: draft.moduleId ? undefined : "Choose the trade this estimate is for.",
    lines: draft.lineItems.some((line) => !line.optional)
      ? unnamed.size > 0
        ? "Give every line a name."
        : undefined
      : draft.lineItems.length > 0
        ? "Add at least one line that isn’t optional."
        : "Add at least one line item.",
    unnamed,
  };
}

/** The section to bring into view for the first problem, top to bottom. */
export function firstErrorSection(errors: DraftErrors): string | undefined {
  if (errors.customer) return BUILDER_SECTION.customer;
  if (errors.module) return BUILDER_SECTION.template;
  if (errors.lines) return BUILDER_SECTION.lines;
  return undefined;
}

export const BUILDER_SECTION = {
  customer: "estimate-customer",
  template: "estimate-template",
  lines: "estimate-lines",
} as const;

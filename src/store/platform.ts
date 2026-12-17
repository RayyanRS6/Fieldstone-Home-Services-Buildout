import { differenceInCalendarDays, parseISO } from "date-fns";
import { create } from "zustand";
import { SEED_COMPANIES } from "@/data/companies";
import { COMPANY_STATUS } from "@/data/labels";
import { MODULE_BY_ID } from "@/data/modules";
import { AUDIT_EVENTS } from "@/data/platform";
import { companyMrr, PLAN_BY_ID } from "@/data/plans";
import type { AuditEvent, Company, GhlConnection, IndustryModule, ModuleId } from "@/types";
import { useWorkspaceStore } from "./workspace";

/**
 * The platform staff member signed in to the admin console — the actor of
 * every audit entry the demo records, unless a caller names someone else.
 */
export const PLATFORM_ACTOR = "Morgan Blake";

/** Who made a change, for the audit log. Workspace screens pass the company user (e.g. its owner). */
export interface AuditOptions {
  actor?: string;
}

/**
 * Platform-level state owned by us, the SaaS operator: the list of company
 * accounts, which industry modules (and which service lines of them) each has,
 * and each one's GoHighLevel connection. Mutations here are immediately
 * reflected in the company workspace (same app, same store).
 */
export interface PlatformState {
  companies: Company[];
  /**
   * The platform audit log, newest first: the seeded last 30 days plus every
   * module, scope, plan, status and GoHighLevel change made in this session.
   */
  auditEvents: AuditEvent[];
  /** Activate / deactivate an industry module for one company. */
  toggleModule: (companyId: string, moduleId: ModuleId, options?: AuditOptions) => void;
  /**
   * Narrow an activated module to some of its service categories, or pass
   * `null` to give the company the whole module again. Listing every category
   * is the same as `null`.
   */
  setServiceScope: (companyId: string, moduleId: ModuleId, categoryIds: string[] | null, options?: AuditOptions) => void;
  /**
   * Edit account fields. Seat limit and MRR follow the plan, status and modules — they are recomputed here.
   * A plan or status change is written to the audit log; leaving "trial" drops `trialEndsAt`.
   */
  updateCompany: (
    companyId: string,
    patch: Partial<Omit<Company, "id" | "ghl" | "mrr" | "seatLimit">>,
    options?: AuditOptions,
  ) => void;
  /**
   * Update a company's GoHighLevel connection (status, location, token…). Status, token, location and
   * webhook changes are written to the audit log; sync counters and timestamps are not.
   */
  updateGhl: (companyId: string, patch: Partial<GhlConnection>, options?: AuditOptions) => void;
  /** Register a new company account and create its workspace. */
  addCompany: (company: Company, options?: AuditOptions) => void;
}

/** What follows from the plan: the seat allowance, and the monthly price for this module mix (nothing while suspended). */
function withBilling(company: Company): Company {
  return {
    ...company,
    seatLimit: PLAN_BY_ID[company.plan].seatsIncluded,
    mrr: company.status === "suspended" ? 0 : companyMrr(company.plan, company.modules),
  };
}

/** Drop scope entries for modules the company no longer has, and the field itself when nothing is narrowed. */
function tidyScope(company: Company): Company {
  if (!company.serviceScope) return company;
  const entries = Object.entries(company.serviceScope).filter(
    ([moduleId, ids]) => company.modules.includes(moduleId as ModuleId) && ids && ids.length > 0,
  );
  const next: Company = { ...company };
  if (entries.length > 0) next.serviceScope = Object.fromEntries(entries);
  else delete next.serviceScope;
  return next;
}

/** A trial date only means something while the account is on trial. */
function tidyTrial(company: Company): Company {
  if (company.status === "trial" || company.trialEndsAt === undefined) return company;
  const next: Company = { ...company };
  delete next.trialEndsAt;
  return next;
}

/* ── Audit log ─────────────────────────────────────────────────────────── */

/** One change, before it gets its id, time, actor and company. */
interface AuditDraft {
  kind: AuditEvent["kind"];
  action: string;
  /** What changed — the part of the target after the company name. */
  detail: string;
}

const AUDIT_ID = /(\d+)$/;

/**
 * Put new entries on top of the log. Drafts are in the order they happened;
 * ids keep rising like the seeded append-only log, and every target reads
 * "<Company name> · <detail>" with `companyId` set for linking and filtering.
 */
function withAudit(events: AuditEvent[], company: Company, drafts: AuditDraft[], options: AuditOptions = {}): AuditEvent[] {
  if (drafts.length === 0) return events;
  const at = new Date().toISOString();
  const first = events.reduce((max, event) => Math.max(max, Number(AUDIT_ID.exec(event.id)?.[1] ?? 0)), 0) + 1;
  const created = drafts.map(
    (draft, index): AuditEvent => ({
      id: `aud_${first + index}`,
      at,
      actor: options.actor ?? PLATFORM_ACTOR,
      action: draft.action,
      target: `${company.name} · ${draft.detail}`,
      companyId: company.id,
      kind: draft.kind,
    }),
  );
  return [...created.reverse(), ...events];
}

/** "Bathroom remodels only" · "Bathroom remodels and Kitchen remodels" · "3 of 6 service lines" · "all service lines". */
function scopeDetail(mod: IndustryModule, granted: readonly string[] | undefined): string {
  if (!granted) return `${mod.name} · all service lines`;
  const names = mod.serviceCategories.filter((category) => granted.includes(category.id)).map((category) => category.name);
  const lines =
    names.length === 1
      ? `${names[0]} only`
      : names.length === 2
        ? `${names[0]} and ${names[1]}`
        : `${names.length} of ${mod.serviceCategories.length} service lines`;
  return `${mod.name} · ${lines}`;
}

/** The plan and status changes between two versions of an account. */
function companyDrafts(before: Company, after: Company): AuditDraft[] {
  const drafts: AuditDraft[] = [];
  if (after.plan !== before.plan) {
    drafts.push({
      kind: "company",
      action: "Plan changed",
      detail: `${PLAN_BY_ID[before.plan].name} → ${PLAN_BY_ID[after.plan].name}`,
    });
  }
  if (after.status !== before.status) {
    const action =
      after.status === "suspended"
        ? "Company suspended"
        : before.status === "suspended"
          ? "Company reactivated"
          : after.status === "past_due"
            ? "Marked past due"
            : before.status === "trial" && after.status === "active"
              ? "Trial converted"
              : "Status changed";
    drafts.push({
      kind: "company",
      action,
      detail: `${COMPANY_STATUS[before.status].label} → ${COMPANY_STATUS[after.status].label}`,
    });
  }
  return drafts;
}

/** The connection change worth an audit entry, if any (sync counters, latency and timestamps are not). */
function ghlDraft(before: GhlConnection, after: GhlConnection): AuditDraft | undefined {
  if (after.status !== before.status) {
    if (after.status === "connected") {
      const action =
        before.status === "pending"
          ? "GoHighLevel connected"
          : before.status === "degraded"
            ? "Connection restored"
            : "GoHighLevel reconnected";
      return { kind: "integration", action, detail: `location ${after.locationId}` };
    }
    if (after.status === "disconnected") {
      return { kind: "integration", action: "GoHighLevel disconnected", detail: "changes are queued until it reconnects" };
    }
    if (after.status === "degraded") {
      return { kind: "integration", action: "Connection degraded", detail: `${after.errors24h} sync errors in 24 hours` };
    }
    return { kind: "integration", action: "Connection reset", detail: "waiting for a private integration token" };
  }
  if (after.tokenLast4 !== before.tokenLast4) {
    return { kind: "integration", action: "Token rotated", detail: `new token ends in ${after.tokenLast4}` };
  }
  if (
    after.locationId !== before.locationId ||
    after.locationName !== before.locationName ||
    after.pipelineName !== before.pipelineName ||
    after.calendarName !== before.calendarName
  ) {
    return { kind: "integration", action: "Connection details updated", detail: after.locationName };
  }
  if (after.scopes.join() !== before.scopes.join()) {
    return { kind: "integration", action: "Scopes updated", detail: `${after.scopes.length} scopes granted` };
  }
  if (after.webhooks !== before.webhooks && after.webhooks === "healthy") {
    return { kind: "integration", action: "Webhooks registered", detail: "contacts, opportunities and appointments" };
  }
  return undefined;
}

/** How a new account starts: created, its modules switched on, and its GoHighLevel connection if it came with one. */
function createdDrafts(company: Company): AuditDraft[] {
  const plan = PLAN_BY_ID[company.plan].name;
  const trialDays = company.trialEndsAt ? differenceInCalendarDays(parseISO(company.trialEndsAt), new Date()) : 0;
  const drafts: AuditDraft[] = [
    {
      kind: "company",
      action: "Company created",
      detail: company.status === "trial" && trialDays > 0 ? `${trialDays}-day trial on ${plan}` : `${plan} plan`,
    },
    ...company.modules.map(
      (moduleId): AuditDraft => ({ kind: "module", action: "Module activated", detail: MODULE_BY_ID[moduleId].name }),
    ),
  ];
  if (company.ghl.status === "connected") {
    drafts.push({ kind: "integration", action: "GoHighLevel connected", detail: `location ${company.ghl.locationId}` });
  }
  return drafts;
}

/* ── Store ─────────────────────────────────────────────────────────────── */

export const usePlatformStore = create<PlatformState>()((set, get) => ({
  companies: SEED_COMPANIES,
  auditEvents: AUDIT_EVENTS,

  toggleModule: (companyId, moduleId, options) => {
    const before = get().companies.find((c) => c.id === companyId);
    if (!before) return;
    const has = before.modules.includes(moduleId);
    const after = tidyScope(
      withBilling({ ...before, modules: has ? before.modules.filter((m) => m !== moduleId) : [...before.modules, moduleId] }),
    );
    const draft: AuditDraft = {
      kind: "module",
      action: has ? "Module deactivated" : "Module activated",
      detail: MODULE_BY_ID[moduleId].name,
    };
    set((s) => ({
      companies: s.companies.map((c) => (c.id === companyId ? after : c)),
      auditEvents: withAudit(s.auditEvents, after, [draft], options),
    }));
    if (!has) useWorkspaceStore.getState().hydrateModule(after, moduleId);
  },

  setServiceScope: (companyId, moduleId, categoryIds, options) => {
    const before = get().companies.find((c) => c.id === companyId);
    const mod = MODULE_BY_ID[moduleId];
    if (!before || !mod || !before.modules.includes(moduleId)) return;
    // Keep catalog order and drop anything that is not a category of this module.
    const all = mod.serviceCategories.map((category) => category.id);
    const granted = categoryIds ? all.filter((id) => categoryIds.includes(id)) : [];
    const whole = categoryIds === null || granted.length === all.length;
    const serviceScope = { ...before.serviceScope };
    if (whole) delete serviceScope[moduleId];
    else serviceScope[moduleId] = granted;
    const after = tidyScope({ ...before, serviceScope });
    const changed = (before.serviceScope?.[moduleId] ?? all).join() !== (after.serviceScope?.[moduleId] ?? all).join();
    set((s) => ({
      companies: s.companies.map((c) => (c.id === companyId ? after : c)),
      auditEvents: changed
        ? withAudit(
            s.auditEvents,
            after,
            [{ kind: "module", action: "Service lines changed", detail: scopeDetail(mod, after.serviceScope?.[moduleId]) }],
            options,
          )
        : s.auditEvents,
    }));
    // Widening the scope brings in price-book items, templates and calculator flows the company did not have.
    useWorkspaceStore.getState().hydrateModule(after, moduleId);
  },

  updateCompany: (companyId, patch, options) => {
    const before = get().companies.find((c) => c.id === companyId);
    if (!before) return;
    const after = tidyTrial(tidyScope(withBilling({ ...before, ...patch })));
    set((s) => ({
      companies: s.companies.map((c) => (c.id === companyId ? after : c)),
      auditEvents: withAudit(s.auditEvents, after, companyDrafts(before, after), options),
    }));
  },

  updateGhl: (companyId, patch, options) => {
    const before = get().companies.find((c) => c.id === companyId);
    if (!before) return;
    const after: Company = { ...before, ghl: { ...before.ghl, ...patch } };
    const draft = ghlDraft(before.ghl, after.ghl);
    set((s) => ({
      companies: s.companies.map((c) => (c.id === companyId ? after : c)),
      auditEvents: draft ? withAudit(s.auditEvents, after, [draft], options) : s.auditEvents,
    }));
  },

  addCompany: (company, options) => {
    const created = tidyTrial(tidyScope(withBilling(company)));
    set((s) => ({
      companies: [created, ...s.companies],
      auditEvents: withAudit(s.auditEvents, created, createdDrafts(created), options),
    }));
    useWorkspaceStore.getState().ensure(created);
  },
}));

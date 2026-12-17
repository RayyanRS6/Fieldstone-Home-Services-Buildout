/**
 * Read hooks for features. Prefer these over touching the zustand stores
 * directly — they return stable references (safe with zustand v5) and already
 * resolve "the current company".
 */
import { useMemo, useRef } from "react";
import { DEFAULT_COMPANY_ID } from "@/data/companies";
import { MODULES } from "@/data/modules";
import { type Catalog, catalogFor } from "@/lib/catalog";
import type {
  Appointment,
  Company,
  Customer,
  Estimate,
  IndustryModule,
  Job,
  Lead,
  TeamMember,
  WorkspaceData,
} from "@/types";
import { type ActionOptions, createWorkspaceActions, type WorkspaceActions } from "./actions";
import { usePlatformStore } from "./platform";
import { useSessionStore } from "./session";
import { useWorkspaceStore, type WorkspaceState } from "./workspace";

/* ── companies ─────────────────────────────────────────────────────────── */

/** Every company account on the platform (admin console). */
export function useCompanies(): Company[] {
  return usePlatformStore((s) => s.companies);
}

export function useCompany(companyId: string | undefined): Company | undefined {
  return usePlatformStore((s) => s.companies.find((c) => c.id === companyId));
}

export function useCompanyBySlug(slug: string | undefined): Company | undefined {
  return usePlatformStore((s) => s.companies.find((c) => c.slug === slug));
}

/** The company whose workspace is open (/app, /field). Never undefined. */
export function useCurrentCompany(): Company {
  const companyId = useSessionStore((s) => s.companyId);
  const companies = usePlatformStore((s) => s.companies);
  return (
    companies.find((c) => c.id === companyId) ??
    companies.find((c) => c.id === DEFAULT_COMPANY_ID) ??
    companies[0]
  );
}

/** Switch the open workspace. */
export function useSwitchCompany(): (companyId: string) => void {
  return useSessionStore((s) => s.setCompanyId);
}

/* ── modules ───────────────────────────────────────────────────────────── */

/** Industry modules activated for a company, in catalog order. */
export function modulesFor(company: Pick<Company, "modules">): IndustryModule[] {
  return MODULES.filter((m) => company.modules.includes(m.id));
}

/** Industry modules activated for the current company. */
export function useEnabledModules(): IndustryModule[] {
  const company = useCurrentCompany();
  return useMemo(() => modulesFor(company), [company]);
}

/**
 * What the current company can sell: its activated modules narrowed to its
 * service scope, with its own price book, estimate templates and calculators
 * filtered to match. Build every service picker, price-book view, template
 * list and calculator from this — never straight from `MODULES` or the raw
 * workspace arrays, or a bathroom-only company would be offered kitchens.
 */
export function useCatalog(): Catalog {
  const { modules, serviceScope } = useCurrentCompany();
  // Only the parts of the workspace the catalog is built from, so moving a lead re-renders nothing here.
  const priceBook = useWorkspaceSlice("priceBook");
  const estimateTemplates = useWorkspaceSlice("estimateTemplates");
  const calculators = useWorkspaceSlice("calculators");
  const settings = useWorkspaceSlice("settings");
  return useMemo(
    () => catalogFor({ modules, serviceScope }, { priceBook, estimateTemplates, calculators, settings }),
    [modules, serviceScope, priceBook, estimateTemplates, calculators, settings],
  );
}

/** The catalog of a specific company (public estimator, admin console). Undefined until the company and its workspace exist. */
export function useCatalogFor(companyId: string | undefined): Catalog | undefined {
  const company = useCompany(companyId);
  const ws = useWorkspaceFor(companyId);
  const modules = company?.modules;
  const serviceScope = company?.serviceScope;
  const priceBook = ws?.priceBook;
  const estimateTemplates = ws?.estimateTemplates;
  const calculators = ws?.calculators;
  const settings = ws?.settings;
  return useMemo(
    () =>
      modules && priceBook && estimateTemplates && calculators && settings
        ? catalogFor({ modules, serviceScope }, { priceBook, estimateTemplates, calculators, settings })
        : undefined,
    [modules, serviceScope, priceBook, estimateTemplates, calculators, settings],
  );
}

/* ── workspace data ────────────────────────────────────────────────────── */

function workspaceOf(state: WorkspaceState, company: Company): WorkspaceData {
  const ws = state.byCompany[company.id];
  if (!ws) throw new Error(`Workspace for "${company.name}" has not been generated`);
  return ws;
}

/**
 * All data for the current company. Re-renders when anything in it changes — every
 * action does that (it logs a sync event and a feed line). Pages may use it;
 * anything always on screen (shell, pickers, rows) reads `useWorkspaceSlice`.
 */
export function useWorkspace(): WorkspaceData {
  const company = useCurrentCompany();
  return useWorkspaceStore((s) => workspaceOf(s, company));
}

/**
 * One part of the current company's workspace (`useWorkspaceSlice("team")`).
 * Re-renders only when that part changes, so a moved lead does not re-render
 * a component that reads the team.
 */
export function useWorkspaceSlice<K extends keyof WorkspaceData>(key: K): WorkspaceData[K] {
  const company = useCurrentCompany();
  return useWorkspaceStore((s) => workspaceOf(s, company)[key]);
}

/**
 * One value picked from the current company's workspace (`useWorkspaceSelect((ws) => ws.leads.find(…))`).
 * Re-renders only when the picked value itself changes (`Object.is`), so a component showing one record
 * sleeps through every action on the others. Return something the store already holds (a record, a
 * number), never a new object or array — that would re-render on every change.
 */
export function useWorkspaceSelect<T>(select: (ws: WorkspaceData) => T): T {
  const company = useCurrentCompany();
  return useWorkspaceStore((s) => select(workspaceOf(s, company)));
}

/** A count's last run: the workspace parts it read, and what it returned. */
interface CountMemo {
  count: (ws: WorkspaceData) => number;
  workspace: WorkspaceData;
  reads: Array<[PropertyKey, unknown]>;
  value: number;
  at: number;
}

/** How long a count is trusted while the parts it reads stay the same (some also read the clock: "today"). */
const COUNT_FRESH_MS = 30_000;

/**
 * A number computed from the current workspace — a count for a badge, a total.
 * Re-renders only when the number itself changes. It is recomputed only when a
 * part of the workspace it read last time has changed (an action patches the
 * store several times — sync log, activity, notifications — and the shell's
 * counts read none of those), and at least every 30 s.
 */
export function useWorkspaceCount(count: (ws: WorkspaceData) => number): number {
  const company = useCurrentCompany();
  const memo = useRef<CountMemo | null>(null);
  return useWorkspaceStore((s) => {
    const ws = workspaceOf(s, company);
    const last = memo.current;
    if (
      last &&
      last.count === count &&
      (last.workspace === ws || last.reads.every(([key, value]) => Reflect.get(ws, key) === value)) &&
      Date.now() - last.at < COUNT_FRESH_MS
    ) {
      last.workspace = ws;
      return last.value;
    }
    const reads: Array<[PropertyKey, unknown]> = [];
    const tracked = new Proxy(ws, {
      get(target, key, receiver) {
        const value = Reflect.get(target, key, receiver);
        reads.push([key, value]);
        return value;
      },
    });
    const value = count(tracked);
    memo.current = { count, workspace: ws, reads, value, at: Date.now() };
    return value;
  });
}

/** Data for a specific company (admin console, public estimator). */
export function useWorkspaceFor(companyId: string | undefined): WorkspaceData | undefined {
  return useWorkspaceStore((s) => (companyId ? s.byCompany[companyId] : undefined));
}

/** Domain actions bound to the current company. `actorId` defaults to the company owner. */
export function useWorkspaceActions(actorId?: string): WorkspaceActions {
  const company = useCurrentCompany();
  return useMemo(() => createWorkspaceActions(company.id, actorId), [company.id, actorId]);
}

/**
 * Domain actions bound to a specific company (public estimator, admin console).
 * Pass `{ quiet: true }` where the person acting is not the company's staff —
 * the public estimator — so nothing about GoHighLevel is toasted at a homeowner.
 */
export function useWorkspaceActionsFor(
  companyId: string,
  actorId?: string,
  options: ActionOptions = {},
): WorkspaceActions {
  const { quiet } = options;
  return useMemo(() => createWorkspaceActions(companyId, actorId, { quiet }), [companyId, actorId, quiet]);
}

export interface Lookups {
  customer: (id: string | undefined) => Customer | undefined;
  member: (id: string | undefined) => TeamMember | undefined;
  lead: (id: string | undefined) => Lead | undefined;
  job: (id: string | undefined) => Job | undefined;
  estimate: (id: string | undefined) => Estimate | undefined;
  appointment: (id: string | undefined) => Appointment | undefined;
}

/**
 * One id → record finder per version of a list, shared by every component that reads it: the store replaces a
 * list when it changes (never edits it in place), so a page of rows that each call `useLookups` builds each map
 * once, not once per row per change.
 */
const finders = new WeakMap<readonly { id: string }[], (id: string | undefined) => unknown>();

function byId<T extends { id: string }>(list: T[]): (id: string | undefined) => T | undefined {
  const known = finders.get(list);
  if (known) return known as (id: string | undefined) => T | undefined;
  const map = new Map(list.map((item) => [item.id, item]));
  const find = (id: string | undefined): T | undefined => (id ? map.get(id) : undefined);
  finders.set(list, find);
  return find;
}

/** O(1) id → record lookups for the current company. Re-renders only when one of those six lists changes. */
export function useLookups(): Lookups {
  const customers = useWorkspaceSlice("customers");
  const team = useWorkspaceSlice("team");
  const leads = useWorkspaceSlice("leads");
  const jobs = useWorkspaceSlice("jobs");
  const estimates = useWorkspaceSlice("estimates");
  const appointments = useWorkspaceSlice("appointments");
  const customer = useMemo(() => byId(customers), [customers]);
  const member = useMemo(() => byId(team), [team]);
  const lead = useMemo(() => byId(leads), [leads]);
  const job = useMemo(() => byId(jobs), [jobs]);
  const estimate = useMemo(() => byId(estimates), [estimates]);
  const appointment = useMemo(() => byId(appointments), [appointments]);
  return useMemo(
    () => ({ customer, member, lead, job, estimate, appointment }),
    [customer, member, lead, job, estimate, appointment],
  );
}

/* ── people ────────────────────────────────────────────────────────────── */

/** The signed-in office user for the demo: the company owner. */
export function useCurrentUser(): TeamMember {
  const team = useWorkspaceSlice("team");
  return team.find((m) => m.role === "owner") ?? team[0];
}

/** The technician persona used in the field app (switchable from the field profile). */
export function useFieldMember(): TeamMember {
  const company = useCurrentCompany();
  const team = useWorkspaceSlice("team");
  const chosen = useSessionStore((s) => s.fieldMemberByCompany[company.id]);
  return (
    team.find((m) => m.id === chosen) ??
    team.find((m) => m.role === "technician") ??
    team[0]
  );
}

/* ── GoHighLevel sync status ───────────────────────────────────────────── */

export interface SyncStatusSummary {
  /**
   * syncing      a push/pull is in flight right now
   * synced       everything is up to date
   * attention    failed events or unresolved conflicts need a person
   * disconnected the GoHighLevel connection is down (changes are queued)
   * pending      GoHighLevel has not been connected yet
   */
  state: "syncing" | "synced" | "attention" | "disconnected" | "pending";
  lastSyncAt?: string;
  /** Pushes and pulls in flight right now. */
  inFlight: number;
  /** Failed events + unresolved conflicts — what "attention" counts. */
  issues: number;
  /** Unresolved conflicts (also counted in `issues`). */
  conflicts: number;
  /** Failed events (also counted in `issues`). */
  failed: number;
  /** Events GoHighLevel rejected for now that are retried automatically. Worth showing, not worth alarming over. */
  retrying: number;
  /**
   * The company is suspended for billing: GoHighLevel sync and automations are paused and changes queue until
   * it is reactivated. `state` then reads "disconnected" — nothing reaches GoHighLevel — whatever the token's health.
   */
  paused: boolean;
}

export function useSyncStatus(): SyncStatusSummary {
  const company = useCurrentCompany();
  const syncEvents = useWorkspaceSlice("syncEvents");
  return useMemo(() => {
    let inFlight = 0;
    let failed = 0;
    let conflicts = 0;
    let retrying = 0;
    // A rejected token ("· 401") is fixed by reconnecting: once the connection is newer than the failure,
    // the failure stays in the log as history but no longer needs anyone.
    const reconnectedMs =
      company.ghl.status === "connected" && company.ghl.connectedAt ? Date.parse(company.ghl.connectedAt) : undefined;
    const superseded = (at: string, detail: string): boolean =>
      reconnectedMs !== undefined && detail.endsWith("· 401") && Date.parse(at) < reconnectedMs;
    for (const event of syncEvents) {
      if (event.status === "syncing") inFlight += 1;
      else if (event.status === "failed") failed += superseded(event.at, event.detail) ? 0 : 1;
      else if (event.status === "retrying") retrying += 1;
      else if (event.status === "conflict" && !event.conflict?.resolved) conflicts += 1;
    }
    const issues = failed + conflicts;
    const lastSyncAt = syncEvents.find((e) => e.status === "success")?.at ?? company.ghl.lastSyncAt;
    const paused = company.status === "suspended";
    const state: SyncStatusSummary["state"] =
      company.ghl.status === "disconnected" || (paused && company.ghl.status !== "pending")
        ? "disconnected"
        : company.ghl.status === "pending"
          ? "pending"
          : inFlight > 0
            ? "syncing"
            : issues > 0
              ? "attention"
              : "synced";
    return { state, lastSyncAt, inFlight, issues, conflicts, failed, retrying, paused };
  }, [company.status, company.ghl.status, company.ghl.lastSyncAt, company.ghl.connectedAt, syncEvents]);
}

/**
 * Pure derivations for the customer list and profile. Everything a row or a
 * profile shows about a customer's work — jobs, lifetime value, open leads,
 * last contact, GoHighLevel sync — is worked out here from the live records,
 * so an action anywhere in the app (a job completed, a text sent, a lead won)
 * shows up on the customer at once.
 */
import { OPEN_STAGE_IDS } from "@/data/pipeline";
import { firstName } from "@/lib/format";
import type { Customer, GhlStatus, Job, JobStatus, Lead, LeadSource, LeadStageId, SyncEvent, WorkspaceData } from "@/types";

const DAY_MS = 86_400_000;

/** The tag that marks a customer on a service agreement. */
export const MAINTENANCE_TAG = "Maintenance plan";

/** Customers not heard from in this many days fall into the re-engagement segment. */
export const STALE_AFTER_DAYS = 60;

const OPEN_STAGES: ReadonlySet<LeadStageId> = new Set(OPEN_STAGE_IDS);
/** Work still in motion: booked, on site or paused. */
const ACTIVE_JOB_STATUSES: ReadonlySet<JobStatus> = new Set<JobStatus>(["scheduled", "in_progress", "on_hold"]);
/** Work delivered — what a lifetime value is made of. */
const DELIVERED_JOB_STATUSES: ReadonlySet<JobStatus> = new Set<JobStatus>(["completed", "invoiced"]);

/** How copy addresses a customer: a person by first name ("Dana"), a business by its whole name. */
export function callName(customer: Pick<Customer, "name" | "type">): string {
  return customer.type === "commercial" ? customer.name : firstName(customer.name);
}

export function isOpenLead(lead: Lead): boolean {
  return OPEN_STAGES.has(lead.stage);
}

export function isActiveJob(job: Job): boolean {
  return ACTIVE_JOB_STATUSES.has(job.status);
}

export function isDeliveredJob(job: Job): boolean {
  return DELIVERED_JOB_STATUSES.has(job.status);
}

/* ── GoHighLevel sync of one contact ───────────────────────────────────── */

/**
 * synced     in step with GoHighLevel
 * syncing    a push for this contact is in flight
 * attention  a failed push or an open conflict waits in the sync log
 * queued     changed while GoHighLevel is offline; goes out on reconnect
 * paused     the GoHighLevel connection is down
 * unsynced   GoHighLevel has not been connected yet
 */
export type ContactSync = "synced" | "syncing" | "attention" | "queued" | "paused" | "unsynced";

const isQueued = (event: SyncEvent): boolean => event.status === "failed" && event.detail.endsWith("· queued");

function contactSyncStates(customers: Customer[], events: SyncEvent[], ghl: GhlStatus): Map<string, ContactSync> {
  const states = new Map<string, ContactSync>();
  // Never connected: nothing has synced, so every contact simply waits for the connection.
  if (ghl === "pending") return states;
  const known = new Set(customers.map((customer) => customer.id));
  // Newest first: a contact's latest event decides "syncing"; any open issue decides "attention".
  for (const event of events) {
    const id = event.recordId;
    if (event.entity !== "contact" || id === undefined || !known.has(id)) continue;
    const current = states.get(id);
    if (ghl === "disconnected") {
      if (isQueued(event)) states.set(id, "queued");
    } else if (event.status === "syncing" && current === undefined) {
      states.set(id, "syncing");
    } else if (
      (event.status === "failed" && !isQueued(event)) ||
      (event.status === "conflict" && !event.conflict?.resolved)
    ) {
      if (current !== "syncing") states.set(id, "attention");
    } else if (current === undefined) {
      states.set(id, "synced");
    }
  }
  return states;
}

/* ── One summary per customer ──────────────────────────────────────────── */

export interface CustomerSummary {
  customer: Customer;
  /** Jobs on record. */
  jobs: number;
  /** Value of the work delivered so far. */
  lifetimeValue: number;
  openLeads: number;
  /** Combined value of the open leads. */
  openLeadValue: number;
  activeJobs: number;
  /** The latest touch — a message, a visit, an estimate, a job or lead update. ISO. */
  lastContactAt: string;
  sync: ContactSync;
}

interface Tally {
  jobs: number;
  delivered: number;
  openLeads: number;
  openLeadValue: number;
  activeJobs: number;
  lastTouch: number;
}

export type SummarySource = Pick<
  WorkspaceData,
  "customers" | "leads" | "jobs" | "estimates" | "appointments" | "conversations" | "syncEvents"
>;

/**
 * Every customer with the numbers the list and profile show. Ordered by last
 * contact, most recent first — the order an office works a contact list in.
 */
export function summarizeCustomers(ws: SummarySource, ghl: GhlStatus, now: number): CustomerSummary[] {
  const tallies = new Map<string, Tally>();
  const tallyOf = (customerId: string): Tally => {
    let entry = tallies.get(customerId);
    if (!entry) {
      entry = { jobs: 0, delivered: 0, openLeads: 0, openLeadValue: 0, activeJobs: 0, lastTouch: 0 };
      tallies.set(customerId, entry);
    }
    return entry;
  };
  const touch = (entry: Tally, at: string | undefined): void => {
    if (!at) return;
    const ms = Date.parse(at);
    if (ms <= now && ms > entry.lastTouch) entry.lastTouch = ms;
  };

  for (const lead of ws.leads) {
    const entry = tallyOf(lead.customerId);
    if (isOpenLead(lead)) {
      entry.openLeads += 1;
      entry.openLeadValue += lead.value;
    }
    touch(entry, lead.updatedAt);
  }
  for (const job of ws.jobs) {
    const entry = tallyOf(job.customerId);
    entry.jobs += 1;
    if (isActiveJob(job)) entry.activeJobs += 1;
    if (isDeliveredJob(job)) entry.delivered += job.revenue;
    touch(entry, job.completedAt);
  }
  for (const estimate of ws.estimates) {
    const entry = tallyOf(estimate.customerId);
    touch(entry, estimate.sentAt);
    touch(entry, estimate.viewedAt);
    touch(entry, estimate.decidedAt);
  }
  for (const appointment of ws.appointments) {
    touch(tallyOf(appointment.customerId), appointment.outcome?.completedAt);
  }
  for (const conversation of ws.conversations) {
    touch(tallyOf(conversation.customerId), conversation.lastMessageAt);
  }

  const sync = contactSyncStates(ws.customers, ws.syncEvents, ghl);
  const fallback: ContactSync = ghl === "pending" ? "unsynced" : ghl === "disconnected" ? "paused" : "synced";

  const summaries = ws.customers.map((customer): CustomerSummary => {
    const entry = tallies.get(customer.id);
    const stored = Date.parse(customer.lastContactAt);
    const lastTouch = Math.max(stored, entry?.lastTouch ?? 0);
    return {
      customer,
      // The stored figures carry history from before these records; the records keep them current.
      jobs: Math.max(customer.jobsCount, entry?.jobs ?? 0),
      lifetimeValue: Math.max(customer.lifetimeValue, entry?.delivered ?? 0),
      openLeads: entry?.openLeads ?? 0,
      openLeadValue: entry?.openLeadValue ?? 0,
      activeJobs: entry?.activeJobs ?? 0,
      lastContactAt: lastTouch === stored ? customer.lastContactAt : new Date(lastTouch).toISOString(),
      sync: sync.get(customer.id) ?? fallback,
    };
  });
  return summaries.sort((a, b) => Date.parse(b.lastContactAt) - Date.parse(a.lastContactAt));
}

/* ── Segments, search and filters ──────────────────────────────────────── */

export type CustomerSegment = "all" | "active_jobs" | "open_leads" | "maintenance" | "stale";

export const SEGMENT_LABEL: Record<CustomerSegment, string> = {
  all: "All",
  active_jobs: "Active jobs",
  open_leads: "Open leads",
  maintenance: "Maintenance plan",
  stale: `No contact in ${STALE_AFTER_DAYS} days`,
};

export function isStale(summary: CustomerSummary, now: number): boolean {
  return now - Date.parse(summary.lastContactAt) > STALE_AFTER_DAYS * DAY_MS;
}

export function inSegment(summary: CustomerSummary, segment: CustomerSegment, now: number): boolean {
  switch (segment) {
    case "all":
      return true;
    case "active_jobs":
      return summary.activeJobs > 0;
    case "open_leads":
      return summary.openLeads > 0;
    case "maintenance":
      return summary.customer.tags.includes(MAINTENANCE_TAG);
    case "stale":
      return isStale(summary, now);
  }
}

/**
 * Name, email, street, city and ZIP by words ("dana austin"), and the phone
 * number by its digits, however it is typed ("512 555 01", "(512) 555-01").
 */
export function matchesQuery(customer: Customer, query: string): boolean {
  const text = query.trim().toLowerCase();
  if (!text) return true;
  const { address } = customer;
  const haystack = [customer.name, customer.email, address.line1, address.line2 ?? "", address.city, address.zip]
    .join(" ")
    .toLowerCase();
  if (text.split(/\s+/).every((word) => haystack.includes(word))) return true;
  const digits = text.replace(/\D/g, "");
  return digits.length >= 3 && customer.phone.replace(/\D/g, "").includes(digits);
}

export interface CustomerFilters {
  query: string;
  type: Customer["type"] | "all";
  tag: string;
  source: LeadSource | "all";
}

export const NO_FILTERS: CustomerFilters = { query: "", type: "all", tag: "all", source: "all" };

export function hasFilters(filters: CustomerFilters): boolean {
  return filters.query.trim() !== "" || filters.type !== "all" || filters.tag !== "all" || filters.source !== "all";
}

export function matchesFilters(customer: Customer, filters: CustomerFilters): boolean {
  return (
    (filters.type === "all" || customer.type === filters.type) &&
    (filters.tag === "all" || customer.tags.includes(filters.tag)) &&
    (filters.source === "all" || customer.source === filters.source) &&
    matchesQuery(customer, filters.query)
  );
}

/** The values the filters can offer — only what is actually in use, so no filter ever leads nowhere. */
export interface CustomerFacets {
  types: Customer["type"][];
  /** Most used first. */
  tags: string[];
  sources: LeadSource[];
}

export function customerFacets(customers: Customer[]): CustomerFacets {
  const types = new Set<Customer["type"]>();
  const tags = new Map<string, number>();
  const sources = new Set<LeadSource>();
  for (const customer of customers) {
    types.add(customer.type);
    sources.add(customer.source);
    for (const tag of customer.tags) tags.set(tag, (tags.get(tag) ?? 0) + 1);
  }
  return {
    types: (["residential", "commercial"] as const).filter((type) => types.has(type)),
    tags: [...tags].sort(([a, countA], [b, countB]) => countB - countA || a.localeCompare(b)).map(([tag]) => tag),
    sources: [...sources],
  };
}

/* ── List totals ───────────────────────────────────────────────────────── */

export interface CustomerStats {
  total: number;
  commercial: number;
  newThisMonth: number;
  newLastMonth: number;
  /** Customers with at least one job. */
  withJobs: number;
  /** Customers with two jobs or more. */
  repeat: number;
  /** Customers whose delivered work has a value. */
  paying: number;
  totalLifetimeValue: number;
}

export function customerStats(summaries: CustomerSummary[], now: Date): CustomerStats {
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
  const stats: CustomerStats = {
    total: summaries.length,
    commercial: 0,
    newThisMonth: 0,
    newLastMonth: 0,
    withJobs: 0,
    repeat: 0,
    paying: 0,
    totalLifetimeValue: 0,
  };
  for (const summary of summaries) {
    const created = Date.parse(summary.customer.createdAt);
    if (summary.customer.type === "commercial") stats.commercial += 1;
    if (created >= monthStart) stats.newThisMonth += 1;
    else if (created >= lastMonthStart) stats.newLastMonth += 1;
    if (summary.jobs > 0) stats.withJobs += 1;
    if (summary.jobs >= 2) stats.repeat += 1;
    if (summary.lifetimeValue > 0) {
      stats.paying += 1;
      stats.totalLifetimeValue += summary.lifetimeValue;
    }
  }
  return stats;
}

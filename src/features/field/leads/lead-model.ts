/**
 * How the technician app slices the pipeline: whose leads they are, which
 * stage filter they fall under, how urgent their next step is. Pure functions
 * — the leads screens memoise them.
 */
import { differenceInCalendarDays, format } from "date-fns";
import type { Tone } from "@/data/labels";
import { OPEN_STAGE_IDS } from "@/data/pipeline";
import { shortDate } from "@/lib/format";
import type { Appointment, Customer, Lead, LeadStageId } from "@/types";

export type LeadScope = "mine" | "team";

/** The open stages one by one, "open" for all of them, "closed" for won and lost. */
export type StageFilter = "open" | Exclude<LeadStageId, "won" | "lost"> | "closed";

export const STAGE_FILTER_LABEL: Record<StageFilter, string> = {
  open: "All open",
  new: "New",
  contacted: "Contacted",
  visit_scheduled: "Site visit",
  estimate_sent: "Estimate sent",
  negotiation: "Negotiation",
  closed: "Won / Lost",
};

export const STAGE_FILTERS: readonly StageFilter[] = [
  "open",
  "new",
  "contacted",
  "visit_scheduled",
  "estimate_sent",
  "negotiation",
  "closed",
];

export function isOpenLead(lead: Pick<Lead, "stage">): boolean {
  return OPEN_STAGE_IDS.includes(lead.stage);
}

export function inStageFilter(lead: Pick<Lead, "stage">, filter: StageFilter): boolean {
  if (filter === "open") return isOpenLead(lead);
  if (filter === "closed") return !isOpenLead(lead);
  return lead.stage === filter;
}

/** Leads the technician owns, or has a visit booked for. */
export function myLeadIds(
  leads: readonly Lead[],
  appointments: readonly Appointment[],
  memberId: string,
): ReadonlySet<string> {
  const ids = new Set<string>();
  for (const appointment of appointments) {
    if (appointment.leadId && appointment.assigneeIds.includes(memberId)) ids.add(appointment.leadId);
  }
  for (const lead of leads) if (lead.ownerId === memberId) ids.add(lead.id);
  return ids;
}

export interface DueInfo {
  /** "Today" · "Tomorrow" · "Fri" · "Dec 12" · "2d overdue" */
  label: string;
  tone: Tone;
  overdue: boolean;
}

/** How a next action's due date reads — overdue in red, today in amber. */
export function dueInfo(dueAt: string, now: Date): DueInfo {
  const due = new Date(dueAt);
  const days = differenceInCalendarDays(due, now);
  if (days < 0) return { label: `${-days}d overdue`, tone: "error", overdue: true };
  if (days === 0) return { label: "Today", tone: "warning", overdue: false };
  if (days === 1) return { label: "Tomorrow", tone: "neutral", overdue: false };
  if (days < 7) return { label: format(due, "EEE"), tone: "neutral", overdue: false };
  return { label: shortDate(due), tone: "neutral", overdue: false };
}

/** "2 overdue · 1 due today" for the technician's open leads; "Nothing overdue" when all is well. */
export function urgencyLine(leads: readonly Lead[], now: Date): string {
  let overdue = 0;
  let today = 0;
  for (const lead of leads) {
    if (!lead.nextAction || !isOpenLead(lead)) continue;
    const days = differenceInCalendarDays(new Date(lead.nextAction.dueAt), now);
    if (days < 0) overdue += 1;
    else if (days === 0) today += 1;
  }
  const parts = [overdue > 0 ? `${overdue} overdue` : "", today > 0 ? `${today} due today` : ""].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : "Nothing overdue";
}

/** Name, job, service, street or city — case-insensitive. */
export function matchesQuery(lead: Lead, customer: Customer | undefined, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const haystack = [
    customer?.name,
    customer?.address.line1,
    customer?.address.city,
    customer?.phone,
    lead.title,
    lead.serviceCategory,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return q.split(/\s+/).every((word) => haystack.includes(word));
}

/** Open leads by what is due first (nothing due last), closed ones by when they closed. */
export function sortLeads(leads: readonly Lead[]): Lead[] {
  return leads.toSorted((a, b) => {
    const openA = isOpenLead(a);
    const openB = isOpenLead(b);
    if (openA !== openB) return openA ? -1 : 1;
    if (openA) {
      const dueA = a.nextAction?.dueAt;
      const dueB = b.nextAction?.dueAt;
      if (dueA && dueB && dueA !== dueB) return dueA.localeCompare(dueB);
      if (dueA && !dueB) return -1;
      if (!dueA && dueB) return 1;
    }
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

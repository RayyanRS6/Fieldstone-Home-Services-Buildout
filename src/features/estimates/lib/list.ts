/** Rows, filters and counts for the estimates list. Pure: pass `now`. */
import { differenceInCalendarDays, parseISO } from "date-fns";
import { estimateTotals } from "@/lib/estimate";
import type { Customer, Estimate, EstimateStatus, ModuleId } from "@/types";

export type StatusFilter = EstimateStatus | "all";
export type OriginFilter = Estimate["origin"] | "all";

/** The status chips, in the order an estimate moves through them. */
export const STATUS_ORDER: readonly EstimateStatus[] = ["draft", "sent", "viewed", "accepted", "declined", "expired"];

/** An open estimate whose validity runs out within this many days is flagged. */
export const EXPIRY_WARNING_DAYS = 5;

export function isAwaitingDecision(estimate: Pick<Estimate, "status">): boolean {
  return estimate.status === "sent" || estimate.status === "viewed";
}

export interface EstimateRow {
  estimate: Estimate;
  customer: Customer | undefined;
  /** What the customer pays, tax included. */
  total: number;
  /** When it went to the customer — or when it was started, for a draft. */
  activityAt: string;
  /** Calendar days until `validUntil` (negative once it has passed). */
  daysLeft: number;
  /** Waiting on the customer and running out within `EXPIRY_WARNING_DAYS`. */
  expiringSoon: boolean;
}

export function toRows(
  estimates: Estimate[],
  customerOf: (id: string) => Customer | undefined,
  now: Date,
): EstimateRow[] {
  return estimates.map((estimate) => {
    const daysLeft = differenceInCalendarDays(parseISO(estimate.validUntil), now);
    return {
      estimate,
      customer: customerOf(estimate.customerId),
      total: estimateTotals(estimate).total,
      activityAt: estimate.sentAt ?? estimate.createdAt,
      daysLeft,
      expiringSoon: isAwaitingDecision(estimate) && daysLeft >= 0 && daysLeft <= EXPIRY_WARNING_DAYS,
    };
  });
}

export interface ListFilters {
  query: string;
  moduleId: ModuleId | "all";
  origin: OriginFilter;
}

/** "1042", "est-1042", a customer's name or a word of the title. */
function matchesQuery(row: EstimateRow, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const { estimate, customer } = row;
  const haystack = `${estimate.number} ${customer?.name ?? ""} ${estimate.title}`.toLowerCase();
  return needle.split(/\s+/).every((word) => haystack.includes(word));
}

/** Everything but the status: the status chips count what these leave. */
export function applyFilters(rows: EstimateRow[], filters: ListFilters): EstimateRow[] {
  return rows.filter(
    (row) =>
      (filters.moduleId === "all" || row.estimate.moduleId === filters.moduleId) &&
      (filters.origin === "all" || row.estimate.origin === filters.origin) &&
      matchesQuery(row, filters.query),
  );
}

export function countByStatus(rows: EstimateRow[]): Record<StatusFilter, number> {
  const counts: Record<StatusFilter, number> = {
    all: rows.length,
    draft: 0,
    sent: 0,
    viewed: 0,
    accepted: 0,
    declined: 0,
    expired: 0,
  };
  for (const row of rows) counts[row.estimate.status] += 1;
  return counts;
}

/** "Expires today" · "Expires tomorrow" · "Expires in 4 days" */
export function expiryLabel(daysLeft: number): string {
  if (daysLeft <= 0) return "Expires today";
  if (daysLeft === 1) return "Expires tomorrow";
  return `Expires in ${daysLeft} days`;
}

/** Numeric part of "EST-1042", for sorting. */
export function estimateSequence(number: string): number {
  const digits = number.match(/\d+/g);
  return digits ? Number(digits[digits.length - 1]) : 0;
}

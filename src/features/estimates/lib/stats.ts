/**
 * The list's month-to-date numbers.
 *
 * Period totals — sent, accepted — come from the dashboard period engine (the
 * whole business plus live activity), so they match the dashboard and Reports.
 * The records are the recent working set: they supply the average value (a
 * proportion) and what is waiting on customers right now, never period counts.
 */
import { resolveDateRange } from "@/components/shared/date-range";
import { buildPeriodSource, isCovered, ratio, totalsBetween } from "@/features/dashboard/period";
import { estimateTotals } from "@/lib/estimate";
import { change } from "@/lib/format";
import type { WorkspaceData } from "@/types";
import { isAwaitingDecision } from "./list";

/** Fewer estimates sent this month than this and the average is taken over every sent estimate on record. */
const MIN_MONTH_SAMPLE = 5;

export interface EstimateStats {
  sent: number;
  /** Change vs the same days of last month; absent when there is nothing to compare with. */
  sentDelta?: number;
  comparisonLabel: string;
  /** Accepted this month, a whole number (the engine's pro-rated history rounded). */
  accepted: number;
  /** accepted ÷ sent this month — the dashboard's "Estimates accepted" rate; absent until one went out. */
  acceptance?: number;
  /** Mean total of the estimates sent (see `averageBasis`); absent when none were sent. */
  averageValue?: number;
  /** "month": over this month's sent estimates; "recent": too few yet, over every sent estimate on record. */
  averageBasis: "month" | "recent";
  awaitingCount: number;
  awaitingValue: number;
  /** Of those awaiting: opened by the customer. */
  viewedCount: number;
}

function within(iso: string | undefined, start: Date, end: Date): boolean {
  if (!iso) return false;
  const at = Date.parse(iso);
  return at >= start.getTime() && at <= end.getTime();
}

function averageTotal(totals: readonly number[]): number | undefined {
  return totals.length > 0 ? totals.reduce((sum, total) => sum + total, 0) / totals.length : undefined;
}

export function estimateStats(
  ws: Pick<WorkspaceData, "analytics" | "leads" | "appointments" | "estimates" | "jobs">,
  now: Date,
): EstimateStats {
  const range = resolveDateRange("month", now);
  const source = buildPeriodSource(ws, now);
  const current = totalsBetween(source, range.start, range.end);
  const previous = isCovered(source, range.previousStart)
    ? totalsBetween(source, range.previousStart, range.previousEnd)
    : undefined;
  // Less than one estimate last month is no baseline: "+400%" off a pro-rated 0.2 would mislead.
  const sentDelta =
    previous && previous.estimatesSent >= 1 ? change(current.estimatesSent, previous.estimatesSent) : undefined;

  const sentTotals: number[] = [];
  const monthTotals: number[] = [];
  let awaitingCount = 0;
  let awaitingValue = 0;
  let viewedCount = 0;
  for (const estimate of ws.estimates) {
    if (estimate.sentAt) {
      const total = estimateTotals(estimate).total;
      sentTotals.push(total);
      if (within(estimate.sentAt, range.start, range.end)) monthTotals.push(total);
    }
    if (isAwaitingDecision(estimate)) {
      awaitingCount += 1;
      awaitingValue += estimateTotals(estimate).total;
      if (estimate.status === "viewed") viewedCount += 1;
    }
  }
  const averageBasis = monthTotals.length >= MIN_MONTH_SAMPLE ? "month" : "recent";

  return {
    sent: Math.round(current.estimatesSent),
    sentDelta,
    comparisonLabel: range.comparisonLabel,
    accepted: Math.round(current.estimatesAccepted),
    acceptance: current.estimatesSent >= 1 ? ratio(current.estimatesAccepted, current.estimatesSent) : undefined,
    averageValue: averageTotal(averageBasis === "month" ? monthTotals : sentTotals),
    averageBasis,
    awaitingCount,
    awaitingValue,
    viewedCount,
  };
}

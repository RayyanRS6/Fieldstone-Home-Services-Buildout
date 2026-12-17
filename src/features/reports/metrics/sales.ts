/**
 * Sales: where leads come from, how they convert, how fast they move and why
 * they are lost. Monthly rates come from the period engine's months; the rest
 * describes the leads and estimates on record (the recent working set).
 */
import { LEAD_SOURCE } from "@/data/labels";
import { OPEN_STAGE_IDS, STAGE_BY_ID } from "@/data/pipeline";
import type { MonthTotals } from "@/features/dashboard/period";
import { ratio } from "@/features/dashboard/period";
import { estimateTotals } from "@/lib/estimate";
import type { Estimate, Lead, LeadSource, LeadStageId } from "@/types";
import { finishedMonths, whole } from "../scope";

const DAY = 86_400_000;

export interface SourceRow {
  source: LeadSource;
  label: string;
  leads: number;
  won: number;
  /** won ÷ leads */
  rate: number;
}

/** Leads on record by source, largest first. */
export function leadsBySource(leads: readonly Lead[]): SourceRow[] {
  const rows = new Map<LeadSource, SourceRow>();
  for (const lead of leads) {
    const row = rows.get(lead.source) ?? { source: lead.source, label: LEAD_SOURCE[lead.source], leads: 0, won: 0, rate: 0 };
    row.leads += 1;
    if (lead.stage === "won") row.won += 1;
    rows.set(lead.source, row);
  }
  return [...rows.values()]
    .map((row) => ({ ...row, rate: ratio(row.won, row.leads) }))
    .toSorted((a, b) => b.leads - a.leads || b.rate - a.rate || a.label.localeCompare(b.label));
}

/** The source that wins most often, among those with enough leads to say so. */
export function bestSource(rows: readonly SourceRow[], minLeads = 5): SourceRow | undefined {
  return rows
    .filter((row) => row.leads >= minLeads && row.won > 0)
    .toSorted((a, b) => b.rate - a.rate || b.leads - a.leads)[0];
}

export interface RateMonth {
  label: string;
  /** Lead → won: estimates accepted ÷ new leads. */
  winRate: number;
  /** Estimates accepted ÷ estimates sent. */
  acceptance: number;
}

export function rateMonths(months: readonly MonthTotals[]): RateMonth[] {
  return finishedMonths(months).map((month) => ({
    label: month.label,
    winRate: ratio(month.estimatesAccepted, month.leads),
    acceptance: ratio(month.estimatesAccepted, month.estimatesSent),
  }));
}

export interface EstimateMonth {
  label: string;
  sent: number;
  accepted: number;
}

export function estimateMonths(months: readonly MonthTotals[]): EstimateMonth[] {
  return finishedMonths(months).map((month) => ({
    label: month.label,
    sent: whole(month.estimatesSent),
    accepted: whole(month.estimatesAccepted),
  }));
}

export interface EstimateValues {
  /** Estimates on record that went out. */
  sent: number;
  averageSent: number | undefined;
  accepted: number;
  averageAccepted: number | undefined;
}

export function estimateValues(estimates: readonly Estimate[]): EstimateValues {
  let sent = 0;
  let sentValue = 0;
  let accepted = 0;
  let acceptedValue = 0;
  for (const estimate of estimates) {
    if (!estimate.sentAt) continue;
    const { total } = estimateTotals(estimate);
    sent += 1;
    sentValue += total;
    if (estimate.status === "accepted") {
      accepted += 1;
      acceptedValue += total;
    }
  }
  return {
    sent,
    averageSent: sent > 0 ? sentValue / sent : undefined,
    accepted,
    averageAccepted: accepted > 0 ? acceptedValue / accepted : undefined,
  };
}

export interface StageAge {
  stage: LeadStageId;
  label: string;
  /** Average days the stage's open leads have sat in it. */
  days: number;
  leads: number;
}

/** How long open leads have been waiting in each stage, in pipeline order. */
export function timeInStage(leads: readonly Lead[], now: number): StageAge[] {
  return OPEN_STAGE_IDS.flatMap((stage) => {
    const waiting = leads.filter((lead) => lead.stage === stage);
    if (waiting.length === 0) return [];
    const total = waiting.reduce((sum, lead) => sum + Math.max(0, now - Date.parse(lead.stageEnteredAt)), 0);
    return [{ stage, label: STAGE_BY_ID[stage].name, days: total / waiting.length / DAY, leads: waiting.length }];
  });
}

/** Average days from a lead coming in to it being won, over the won leads on record. */
export function salesCycle(leads: readonly Lead[]): { days: number; won: number } | undefined {
  const won = leads.filter((lead) => lead.stage === "won");
  if (won.length === 0) return undefined;
  const total = won.reduce(
    (sum, lead) => sum + Math.max(0, Date.parse(lead.stageEnteredAt) - Date.parse(lead.createdAt)),
    0,
  );
  return { days: total / won.length / DAY, won: won.length };
}

/** Average days from a lead coming in to its estimate going out. */
export function leadToEstimate(
  leads: readonly Lead[],
  estimateById: (id: string | undefined) => Estimate | undefined,
): { days: number; count: number } | undefined {
  const spans = leads.flatMap((lead) => {
    const sentAt = estimateById(lead.estimateId)?.sentAt;
    const span = sentAt ? Date.parse(sentAt) - Date.parse(lead.createdAt) : Number.NaN;
    return Number.isFinite(span) && span >= 0 ? [span] : [];
  });
  if (spans.length === 0) return undefined;
  return { days: spans.reduce((sum, span) => sum + span, 0) / spans.length / DAY, count: spans.length };
}

export interface LostReason {
  reason: string;
  count: number;
  /** What the lost leads were worth. */
  value: number;
}

export function lostReasons(leads: readonly Lead[]): LostReason[] {
  const rows = new Map<string, LostReason>();
  for (const lead of leads) {
    if (lead.stage !== "lost") continue;
    const reason = lead.lostReason?.trim() || "No reason given";
    const row = rows.get(reason) ?? { reason, count: 0, value: 0 };
    row.count += 1;
    row.value += lead.value;
    rows.set(reason, row);
  }
  return [...rows.values()].toSorted((a, b) => b.count - a.count || b.value - a.value || a.reason.localeCompare(b.reason));
}

export interface Opportunity {
  lead: Lead;
  /** Value × the stage's win probability. */
  weighted: number;
  daysInStage: number;
}

/** Open leads, most valuable first. */
export function openOpportunities(leads: readonly Lead[], now: number): Opportunity[] {
  return leads
    .filter((lead) => OPEN_STAGE_IDS.includes(lead.stage))
    .map((lead) => ({
      lead,
      weighted: lead.value * STAGE_BY_ID[lead.stage].probability,
      daysInStage: Math.max(0, (now - Date.parse(lead.stageEnteredAt)) / DAY),
    }))
    .toSorted((a, b) => b.lead.value - a.lead.value || b.weighted - a.weighted);
}

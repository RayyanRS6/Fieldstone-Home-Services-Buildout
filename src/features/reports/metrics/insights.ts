/**
 * "Highlights": short plain-English findings, each computed from the same
 * numbers the charts show and only written when the data can carry it — a
 * comparison needs a baseline, a ranking needs a fair sample.
 */
import { ratio } from "@/features/dashboard/period";
import { money, percent, plural } from "@/lib/format";
import type { Appointment, Estimate, Lead } from "@/types";
import { type ReportScope, whole } from "../scope";
import type { ServiceSplit } from "./financial";
import { bestSource, leadsBySource, leadToEstimate } from "./sales";

export type InsightTrend = "up" | "down" | "steady";

export interface Insight {
  id: string;
  trend: InsightTrend;
  /** Whether the direction is good news — colours the icon. */
  tone: "positive" | "negative" | "neutral";
  text: string;
  detail: string;
}

const MAX_INSIGHTS = 5;
/**
 * A change that rounds to 0.0% (or 0.0 points) held steady — the same rule
 * the KPI strip's delta chips follow, so a highlight never contradicts one.
 */
const STEADY = 0.0005;

function points(diff: number): string {
  return `${diff > 0 ? "+" : "−"}${Math.abs(diff * 100).toFixed(1)} pts`;
}

function lower(label: string): string {
  return label.charAt(0).toLowerCase() + label.slice(1);
}

function revenueChange(scope: ReportScope, subject: string): Insight | undefined {
  const { current, previous, range } = scope;
  if (!previous || previous.revenue <= 0 || current.revenue <= 0) return undefined;
  const change = current.revenue / previous.revenue - 1;
  const detail = `${money(current.revenue)} against ${money(previous.revenue)}`;
  if (Math.abs(change) < STEADY) {
    return { id: "revenue", trend: "steady", tone: "neutral", text: `${subject} held steady ${range.comparisonLabel}`, detail };
  }
  // One decimal, as the KPI's chip prints it: "fell 7.1%", and never "fell 0%".
  return {
    id: "revenue",
    trend: change > 0 ? "up" : "down",
    tone: change > 0 ? "positive" : "negative",
    text: `${subject} ${change > 0 ? "grew" : "fell"} ${percent(Math.abs(change), 1)} ${range.comparisonLabel}`,
    detail,
  };
}

function industryLeader(scope: ReportScope): Insight | undefined {
  const { inView, current, previous, range } = scope;
  if (inView.length < 2 || current.revenue <= 0) return undefined;
  const [top] = inView.toSorted((a, b) => (current.revenueByModule[b.id] ?? 0) - (current.revenueByModule[a.id] ?? 0));
  const revenue = current.revenueByModule[top.id] ?? 0;
  if (revenue <= 0) return undefined;
  const share = revenue / current.revenue;
  const before = previous && previous.revenue > 0 ? (previous.revenueByModule[top.id] ?? 0) / previous.revenue : undefined;
  const shift = before === undefined ? 0 : share - before;
  return {
    id: "mix",
    trend: Math.abs(shift) < STEADY ? "steady" : shift > 0 ? "up" : "down",
    tone: "neutral",
    text: `${top.name} drove ${percent(share)} of revenue`,
    detail:
      before === undefined || Math.abs(shift) < STEADY
        ? `${money(revenue)} of ${money(current.revenue)} · ${lower(range.label)}`
        : `${money(revenue)} of ${money(current.revenue)} · ${points(shift)} ${range.comparisonLabel}`,
  };
}

function serviceLeader(scope: ReportScope, split: ServiceSplit): Insight | undefined {
  if (scope.inView.length !== 1 || split.total <= 0) return undefined;
  const named = split.rows.filter((row) => !row.key.endsWith(":other") && row.revenue > 0);
  const jobs = split.rows.reduce((sum, row) => sum + row.jobs, 0);
  const [top] = named;
  if (!top || named.length < 2 || jobs < 3) return undefined;
  const subject = scope.focus ? `${scope.focus.name} revenue` : "revenue";
  return {
    id: "mix",
    trend: "steady",
    tone: "neutral",
    text: `${top.label} brought in ${percent(top.share)} of ${subject}`,
    detail: `${money(top.revenue)} · split by the ${plural(jobs, "completed job")} on record`,
  };
}

function sourceLeader(leads: readonly Lead[]): Insight | undefined {
  const rows = leadsBySource(leads);
  const total = rows.reduce((sum, row) => sum + row.leads, 0);
  const won = rows.reduce((sum, row) => sum + row.won, 0);
  const best = bestSource(rows);
  if (!best || total < 8 || won === 0 || rows.length < 2) return undefined;
  const average = won / total;
  const lift = best.rate / average;
  if (lift < 1.25) return undefined;
  return {
    id: "source",
    trend: "up",
    tone: "positive",
    text: `${best.label} leads convert ${lift.toFixed(1)}× better than average`,
    detail: `${percent(best.rate)} won vs ${percent(average)} across ${plural(total, "lead")} on record`,
  };
}

function conversionShift(scope: ReportScope): Insight | undefined {
  const { current, previous, range } = scope;
  // From the counts as printed, so the line quotes the same rate as the Lead → won KPI.
  if (!previous || whole(previous.leads) <= 0 || whole(current.leads) <= 0) return undefined;
  const now = ratio(whole(current.estimatesAccepted), whole(current.leads));
  const shift = now - ratio(whole(previous.estimatesAccepted), whole(previous.leads));
  if (Math.abs(shift) < STEADY) {
    return {
      id: "conversion",
      trend: "steady",
      tone: "neutral",
      text: `Lead → won rate held at ${percent(now, 1)}`,
      detail: `Unchanged ${range.comparisonLabel}`,
    };
  }
  return {
    id: "conversion",
    trend: shift > 0 ? "up" : "down",
    tone: shift > 0 ? "positive" : "negative",
    text: `Lead → won rate ${shift > 0 ? "rose" : "fell"} to ${percent(now, 1)}`,
    detail: `${points(shift)} ${range.comparisonLabel}`,
  };
}

function estimateSpeed(leads: readonly Lead[], estimateById: (id: string | undefined) => Estimate | undefined): Insight | undefined {
  const speed = leadToEstimate(leads, estimateById);
  if (!speed || speed.count < 3) return undefined;
  return {
    id: "speed",
    trend: "steady",
    tone: "neutral",
    text:
      speed.days < 1
        ? "Leads get an estimate in under a day on average"
        : `Average time from lead to estimate: ${speed.days.toFixed(1)} days`,
    detail: `Across ${plural(speed.count, "estimate")} sent to recent leads`,
  };
}

function marginShift(scope: ReportScope): Insight | undefined {
  const { current, previous, range, focus } = scope;
  // Costs are not split by industry, so one industry's margin is the business's: nothing to say about it.
  if (focus || !previous || previous.revenue <= 0 || current.revenue <= 0) return undefined;
  const margin = 1 - current.costs / current.revenue;
  const shift = margin - (1 - previous.costs / previous.revenue);
  const profit = `${money(current.revenue - current.costs)} net profit`;
  if (Math.abs(shift) < STEADY) {
    return { id: "margin", trend: "steady", tone: "neutral", text: `Net margin held at ${percent(margin, 1)}`, detail: profit };
  }
  return {
    id: "margin",
    trend: shift > 0 ? "up" : "down",
    tone: shift > 0 ? "positive" : "negative",
    text: `Net margin ${shift > 0 ? "improved" : "slipped"} to ${percent(margin, 1)}`,
    detail: `${points(shift)} ${range.comparisonLabel} · ${profit}`,
  };
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function busiestDay(appointments: readonly Appointment[]): Insight | undefined {
  const live = appointments.filter((appointment) => appointment.status !== "cancelled");
  if (live.length < 10) return undefined;
  const counts = WEEKDAYS.map(() => 0);
  for (const appointment of live) counts[new Date(appointment.start).getDay()] += 1;
  const top = counts.indexOf(Math.max(...counts));
  return {
    id: "busiest",
    trend: "steady",
    tone: "neutral",
    text: `${WEEKDAYS[top]}s are the busiest day on the schedule`,
    detail: `${percent(counts[top] / live.length)} of ${plural(live.length, "appointment")} on record`,
  };
}

export function selectInsights(
  scope: ReportScope,
  split: ServiceSplit,
  estimateById: (id: string | undefined) => Estimate | undefined,
): Insight[] {
  const subject = scope.focus ? `${scope.focus.name} revenue` : "Revenue";
  const candidates = [
    revenueChange(scope, subject),
    industryLeader(scope) ?? serviceLeader(scope, split),
    sourceLeader(scope.leads),
    conversionShift(scope),
    estimateSpeed(scope.leads, estimateById),
    marginShift(scope),
    busiestDay(scope.appointments),
  ];
  return candidates.filter((insight): insight is Insight => insight !== undefined).slice(0, MAX_INSIGHTS);
}

/**
 * Job-level money: what each job brings in, what it has cost so far, and the
 * margin it is heading for. Pure — the hooks feed it the store's records.
 *
 * A finished job (completed or invoiced) is measured on its actual costs. An
 * open job has not booked all of its costs yet, so its profit and margin are
 * projected on the larger of the costs so far and the budget: a tune-up booked
 * for tomorrow would otherwise read as a 100% margin.
 */
import { type CostPart, HEALTHY_MARGIN, type MarginHealth, marginHealth, WATCH_MARGIN } from "@/features/finance/labels";
import type { Job, JobCosts, JobStatus } from "@/types";

export const FINISHED_STATUSES: readonly JobStatus[] = ["completed", "invoiced"];

/** Dollars of rounding noise below which a job counts as on budget. */
const BUDGET_TOLERANCE = 0.5;

export function costTotal(costs: JobCosts): number {
  return costs.labor + costs.materials + costs.subcontractors + costs.other;
}

export interface JobFinancials {
  job: Job;
  customerName: string;
  finished: boolean;
  /** Actual costs booked so far. */
  costs: number;
  budget: number;
  /** Actual costs once finished; until then the larger of the costs so far and the budget. */
  expectedCosts: number;
  profit: number;
  /** Profit ÷ revenue; undefined for a job without revenue. */
  margin: number | undefined;
  /** Costs so far minus the budget: above zero is over budget. */
  variance: number;
  overBudget: boolean;
  /** Revenue of a completed job that has not been invoiced yet. */
  unbilled: number;
}

export function jobFinancials(job: Job, customerName: string): JobFinancials {
  const finished = FINISHED_STATUSES.includes(job.status);
  const costs = costTotal(job.costs);
  const budget = costTotal(job.budget);
  const expectedCosts = finished ? costs : Math.max(costs, budget);
  const profit = job.revenue - expectedCosts;
  const variance = costs - budget;
  return {
    job,
    customerName,
    finished,
    costs,
    budget,
    expectedCosts,
    profit,
    margin: job.revenue > 0 ? profit / job.revenue : undefined,
    variance,
    overBudget: budget > 0 && variance > BUDGET_TOLERANCE,
    unbilled: job.status === "completed" ? Math.max(0, job.revenue - job.invoiced) : 0,
  };
}

/** A job's costs if `amount` more were booked to `part` — what the expense sheet previews. */
export function withExtraCost(job: Job, part: CostPart, amount: number): Job {
  return { ...job, costs: { ...job.costs, [part]: job.costs[part] + amount } };
}

/**
 * The jobs a period is about: finished inside it, or open and started by its
 * end. Cancelled jobs carry no profit to speak of and are left out.
 */
export function jobsInPeriod(jobs: readonly Job[], start: Date, end: Date): Job[] {
  const from = start.getTime();
  const to = end.getTime();
  return jobs.filter((job) => {
    if (job.status === "cancelled") return false;
    if (FINISHED_STATUSES.includes(job.status)) {
      const at = Date.parse(job.completedAt ?? job.scheduledEnd);
      return at >= from && at <= to;
    }
    return Date.parse(job.scheduledStart) <= to;
  });
}

export interface JobBookSummary {
  count: number;
  finished: number;
  open: number;
  /** Revenue-weighted margin of the finished jobs; undefined until one has revenue. */
  averageMargin: number | undefined;
  overBudget: number;
  /** How far over budget the over-budget jobs are, together. */
  overBy: number;
  unbilled: number;
  unbilledJobs: number;
}

export function summarizeJobs(rows: readonly JobFinancials[]): JobBookSummary {
  let finished = 0;
  let revenue = 0;
  let profit = 0;
  let overBudget = 0;
  let overBy = 0;
  let unbilled = 0;
  let unbilledJobs = 0;
  for (const row of rows) {
    if (row.finished) {
      finished += 1;
      revenue += row.job.revenue;
      profit += row.profit;
    }
    if (row.overBudget) {
      overBudget += 1;
      overBy += row.variance;
    }
    if (row.unbilled > 0) {
      unbilled += row.unbilled;
      unbilledJobs += 1;
    }
  }
  return {
    count: rows.length,
    finished,
    open: rows.length - finished,
    averageMargin: revenue > 0 ? profit / revenue : undefined,
    overBudget,
    overBy,
    unbilled,
    unbilledJobs,
  };
}

/* ── margin distribution ───────────────────────────────────────────────── */

interface MarginBand {
  label: string;
  /** Inclusive lower bound. */
  min: number;
}

/** Ascending; each band runs up to the next one's `min`. Edges sit on the health thresholds. */
const MARGIN_BANDS: readonly MarginBand[] = [
  { label: "Loss", min: Number.NEGATIVE_INFINITY },
  { label: "0–15%", min: 0 },
  { label: "15–25%", min: 0.15 },
  { label: "25–40%", min: WATCH_MARGIN },
  { label: "40–55%", min: HEALTHY_MARGIN },
  { label: "55%+", min: 0.55 },
];

/**
 * One row per band, its count under the key of the band's health — so a
 * stacked bar chart paints every band in its own tone. The other two keys are
 * left out rather than zero, so a tooltip lists only the band's own count.
 */
export type MarginBandRow = { label: string } & Partial<Record<MarginHealth, number>>;

export function marginDistribution(rows: readonly JobFinancials[]): MarginBandRow[] {
  const counts = MARGIN_BANDS.map(() => 0);
  for (const row of rows) {
    if (!row.finished || row.margin === undefined) continue;
    const margin = row.margin;
    const index = MARGIN_BANDS.findLastIndex((band) => margin >= band.min);
    counts[Math.max(0, index)] += 1;
  }
  return MARGIN_BANDS.map((band, index) => {
    // A band's health is the health of its lower edge (the "Loss" band is plainly low).
    const health = Number.isFinite(band.min) ? marginHealth(band.min) : "low";
    const row: MarginBandRow = { label: band.label };
    row[health] = counts[index];
    return row;
  });
}

/* ── ranking ───────────────────────────────────────────────────────────── */

export interface RankedJobs {
  /** Highest margin first. */
  most: JobFinancials[];
  /** Lowest margin first; never repeats a job from `most`. */
  least: JobFinancials[];
  /** Finished jobs ranked in all. */
  total: number;
}

/** Finished jobs with revenue, split into a top and a bottom list of at most `size` each. */
export function rankJobs(rows: readonly JobFinancials[], size: number): RankedJobs {
  const ranked = rows
    .filter((row) => row.finished && row.margin !== undefined)
    .toSorted((a, b) => (b.margin ?? 0) - (a.margin ?? 0) || b.job.revenue - a.job.revenue);
  const top = Math.min(size, Math.ceil(ranked.length / 2));
  const bottom = Math.min(size, ranked.length - top);
  return {
    most: ranked.slice(0, top),
    least: ranked.slice(ranked.length - bottom).toReversed(),
    total: ranked.length,
  };
}

/**
 * "Revenue by service": the most useful split this company has.
 *
 *   several trades          by trade (module colours), from the period engine
 *   one trade, many services by service category
 *   one service (Luxe)      by job type of that service
 *
 * Every split adds up to the period engine's revenue. A single trade's split
 * by service is not in the analytics, so the completed jobs on record lend
 * their proportions to it — the period's own when there are enough of them,
 * otherwise every job on record. The records are a sample of the work, not
 * all of it, and are never summed for the total.
 *
 * A split needs two slices to say anything. When the chosen period has no
 * revenue to split, the window widens to the last 12 months and the card
 * says so.
 */
import { chartColor } from "@/components/charts";
import type { Catalog } from "@/lib/catalog";
import type { IndustryModule, Job, ModuleId } from "@/types";
import { type PeriodSource, totalsBetween } from "./period";

export interface ServiceSlice {
  key: string;
  label: string;
  value: number;
  color: string;
}

export type ServiceMixDimension = "trade" | "service" | "jobType";

/** What the slices cover: the chosen period or the last 12 months ("all" — every completed job on record — is no longer produced). */
export type ServiceMixWindow = "period" | "year" | "all";

export interface ServiceMix {
  dimension: ServiceMixDimension;
  window: ServiceMixWindow;
  /** Largest first; at most five (the tail folds into "Other"). */
  slices: ServiceSlice[];
  total: number;
  /** The single service when the split is by job type. */
  serviceName?: string;
}

export interface ServiceMixInput {
  modules: readonly IndustryModule[];
  catalog: Catalog;
  jobs: readonly Job[];
  source: PeriodSource;
  range: { start: Date; end: Date };
}

const MAX_SLICES = 5;
/** Completed jobs a period needs on record before its own split is trusted over the long-run one. */
const MIN_SAMPLE = 8;
/** Ranked colours for a split inside one trade: brand first, the soft neutral kept for "Other". */
const RANKED_COLORS = [chartColor(0), chartColor(3), chartColor(4), chartColor(1)];
const OTHER_COLOR = chartColor(2);

/** Revenue per named slice, plus what fits no name (it joins the "Other" slice). */
interface Grouped {
  named: Map<string, number>;
  other: number;
}

function ranked({ named, other }: Grouped): ServiceSlice[] {
  const sorted = [...named.entries()]
    .filter(([, value]) => value > 0)
    .toSorted((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  // Room for every named slice when nothing is left over; otherwise keep one place for "Other".
  const room = other > 0 || sorted.length > MAX_SLICES ? MAX_SLICES - 1 : MAX_SLICES;
  const head = sorted.slice(0, room);
  const rest = other + sorted.slice(room).reduce((sum, [, value]) => sum + value, 0);
  const slices = head.map(([label, value], index) => ({ key: label, label, value, color: RANKED_COLORS[index] ?? OTHER_COLOR }));
  return rest > 0 ? [...slices, { key: "other", label: "Other", value: rest, color: OTHER_COLOR }] : slices;
}

function tradeSlices(byModule: Partial<Record<ModuleId, number>>, modules: readonly IndustryModule[]): ServiceSlice[] {
  return modules
    .map((module) => ({ key: module.id, label: module.name, value: byModule[module.id] ?? 0, color: module.tone.color }))
    .filter((slice) => slice.value > 0)
    .toSorted((a, b) => b.value - a.value);
}

function completedBetween(jobs: readonly Job[], start: number, end: number): Job[] {
  return jobs.filter((job) => {
    if (!job.completedAt || job.status === "cancelled") return false;
    const at = Date.parse(job.completedAt);
    return at >= start && at <= end;
  });
}

function sumBy(jobs: readonly Job[], keyOf: (job: Job) => string | undefined): Grouped {
  const grouped: Grouped = { named: new Map(), other: 0 };
  for (const job of jobs) {
    const key = keyOf(job);
    if (key === undefined) grouped.other += job.revenue;
    else grouped.named.set(key, (grouped.named.get(key) ?? 0) + job.revenue);
  }
  return grouped;
}

/** The records' proportions applied to a total from the period engine. */
function scaledTo(grouped: Grouped, revenue: number): Grouped {
  const recorded = [...grouped.named.values()].reduce((sum, value) => sum + value, grouped.other);
  if (recorded <= 0 || revenue <= 0) return { named: new Map(), other: 0 };
  const factor = revenue / recorded;
  return {
    named: new Map([...grouped.named].map(([key, value]) => [key, value * factor])),
    other: grouped.other * factor,
  };
}

const total = (slices: readonly ServiceSlice[]): number => slices.reduce((sum, slice) => sum + slice.value, 0);

export function selectServiceMix({ modules, catalog, jobs, source, range }: ServiceMixInput): ServiceMix {
  // Several trades: split by trade, from the same totals as the KPIs.
  if (modules.length > 1) {
    const period = tradeSlices(totalsBetween(source, range.start, range.end).revenueByModule, modules);
    if (period.length >= 2) return { dimension: "trade", window: "period", slices: period, total: total(period) };
    const year = tradeSlices(
      totalsBetween(source, new Date(source.coveredFrom), new Date(source.now)).revenueByModule,
      modules,
    );
    return { dimension: "trade", window: "year", slices: year, total: total(year) };
  }

  // One trade: split by what it sells, from the completed jobs themselves.
  const categories = modules[0] ? (catalog.byModule[modules[0].id]?.categories ?? []) : [];
  const single = categories.length === 1 ? categories[0] : undefined;
  // A job type is matched by the job's title; work described in the customer's own words joins "Other".
  const keyOf = (job: Job): string | undefined => {
    if (!single) return job.serviceCategory;
    const title = job.title.trim().toLowerCase();
    return single.jobTypes.find((jobType) => jobType.name.toLowerCase() === title)?.name;
  };
  const dimension: ServiceMixDimension = single ? "jobType" : "service";
  const serviceName = single?.name;

  // The period's own completed jobs lend their proportions when there are enough of them to be a fair sample;
  // otherwise every completed job on record does (three gutter jobs say little about a roofer's month).
  const inPeriod = completedBetween(jobs, range.start.getTime(), range.end.getTime());
  const sample = inPeriod.length >= MIN_SAMPLE ? inPeriod : completedBetween(jobs, 0, source.now);
  const periodRevenue = totalsBetween(source, range.start, range.end).revenue;
  const period = ranked(scaledTo(sumBy(sample, keyOf), periodRevenue));
  if (period.length >= 2) return { dimension, window: "period", slices: period, total: total(period), serviceName };
  const yearRevenue = totalsBetween(source, new Date(source.coveredFrom), new Date(source.now)).revenue;
  const year = ranked(scaledTo(sumBy(completedBetween(jobs, 0, source.now), keyOf), yearRevenue));
  return { dimension, window: "year", slices: year, total: total(year), serviceName };
}

/**
 * Financial: revenue, costs and profit from the period engine, split by
 * industry (exact — the analytics carry it) and by service or job type (the
 * completed jobs on record lend their proportions to the period's revenue).
 * Job margin is a job's revenue less its own labor and materials — before
 * the overhead that the net margin also carries.
 */
// From its file: Finance's profit split reads this model, and a model needn't pull in recharts.
import { chartColor } from "@/components/charts/legend";
import { EXPENSE_CATEGORY } from "@/data/labels";
import type { MonthTotals, PeriodTotals } from "@/features/dashboard/period";
import { ratio } from "@/features/dashboard/period";
import type { Catalog } from "@/lib/catalog";
import type { Customer, Expense, ExpenseCategory, IndustryModule, Job, ModuleId } from "@/types";
import { completedJobs, finishedMonths } from "../scope";

export interface MoneyMonth {
  label: string;
  revenue: number;
  costs: number;
  profit: number;
  /** Revenue per completed job (0 in a month without jobs). */
  averageJob: number;
}

export function moneyMonths(months: readonly MonthTotals[]): MoneyMonth[] {
  return finishedMonths(months).map((month) => ({
    label: month.label,
    revenue: Math.round(month.revenue),
    costs: Math.round(month.costs),
    profit: Math.round(month.revenue - month.costs),
    averageJob: month.jobsCompleted >= 0.5 ? Math.round(month.revenue / month.jobsCompleted) : 0,
  }));
}

export type SplitDimension = "industry" | "service" | "jobType";

export interface ServiceRow {
  key: string;
  label: string;
  moduleId: ModuleId;
  /** The period's revenue for this slice. */
  revenue: number;
  /** Share of the period's revenue. */
  share: number;
  /** Completed jobs on record. */
  jobs: number;
  averageJob: number | undefined;
  /** (revenue − the jobs' own costs) ÷ revenue, over the completed jobs on record. */
  jobMargin: number | undefined;
}

export interface ServiceSplit {
  dimension: SplitDimension;
  rows: ServiceRow[];
  /** The period's revenue across the rows. */
  total: number;
  /** The one service, when the split is by job type. */
  serviceName?: string;
}

interface Tally {
  revenue: number;
  cost: number;
  jobs: number;
}

const OTHER = "other";

function jobCost(job: Job): number {
  return job.costs.labor + job.costs.materials + job.costs.subcontractors + job.costs.other;
}

function add(tallies: Map<string, Tally>, key: string, job: Job): void {
  const tally = tallies.get(key) ?? { revenue: 0, cost: 0, jobs: 0 };
  tally.revenue += job.revenue;
  tally.cost += jobCost(job);
  tally.jobs += 1;
  tallies.set(key, tally);
}

function sumOf(tallies: Iterable<Tally>): number {
  let total = 0;
  for (const tally of tallies) total += tally.revenue;
  return total;
}

function rowFrom(key: string, label: string, moduleId: ModuleId, revenue: number, tally: Tally | undefined): Omit<ServiceRow, "share"> {
  return {
    key,
    label,
    moduleId,
    revenue,
    jobs: tally?.jobs ?? 0,
    averageJob: tally && tally.jobs > 0 ? tally.revenue / tally.jobs : undefined,
    jobMargin: tally && tally.revenue > 0 ? (tally.revenue - tally.cost) / tally.revenue : undefined,
  };
}

function withShares(rows: Omit<ServiceRow, "share">[]): { rows: ServiceRow[]; total: number } {
  const total = rows.reduce((sum, row) => sum + row.revenue, 0);
  return {
    total,
    rows: rows
      .map((row) => ({ ...row, share: ratio(row.revenue, total) }))
      .toSorted((a, b) => b.revenue - a.revenue || b.jobs - a.jobs || a.label.localeCompare(b.label)),
  };
}

/** The split that says the most: industries when several are in view, else services — or job types for a one-service business. */
export function naturalDimension(inView: readonly IndustryModule[], catalog: Catalog): SplitDimension {
  if (inView.length > 1) return "industry";
  const categories = inView[0] ? (catalog.byModule[inView[0].id]?.categories ?? []) : [];
  return categories.length === 1 ? "jobType" : "service";
}

export function serviceSplit(
  dimension: SplitDimension,
  inView: readonly IndustryModule[],
  catalog: Catalog,
  jobs: readonly Job[],
  current: PeriodTotals,
): ServiceSplit {
  const done = completedJobs(jobs);

  if (dimension === "industry") {
    const tallies = new Map<string, Tally>();
    for (const job of done) add(tallies, job.moduleId, job);
    return {
      dimension,
      ...withShares(
        inView.map((module) =>
          rowFrom(module.id, module.name, module.id, current.revenueByModule[module.id] ?? 0, tallies.get(module.id)),
        ),
      ),
    };
  }

  const rows: Omit<ServiceRow, "share">[] = [];
  let serviceName: string | undefined;
  for (const module of inView) {
    const categories = catalog.byModule[module.id]?.categories ?? [];
    const single = dimension === "jobType" && categories.length === 1 ? categories[0] : undefined;
    serviceName ??= single?.name;
    // Slices this industry's period revenue is split into: categories, or the one category's job types.
    const slices = single
      ? single.jobTypes.map((jobType) => ({ key: jobType.id, label: jobType.name }))
      : categories.map((category) => ({ key: category.id, label: category.name }));
    const keyOf = (job: Job): string => {
      const name = (single ? job.title : job.serviceCategory).trim().toLowerCase();
      return slices.find((slice) => slice.label.toLowerCase() === name)?.key ?? OTHER;
    };
    const tallies = new Map<string, Tally>();
    for (const job of done) if (job.moduleId === module.id) add(tallies, keyOf(job), job);
    const recorded = sumOf(tallies.values());
    const revenue = current.revenueByModule[module.id] ?? 0;
    const portion = (tally: Tally | undefined): number =>
      recorded > 0 && tally ? (revenue * tally.revenue) / recorded : 0;
    for (const slice of slices) {
      rows.push(rowFrom(`${module.id}:${slice.key}`, slice.label, module.id, portion(tallies.get(slice.key)), tallies.get(slice.key)));
    }
    // Work outside the named slices — or all of it, while nothing is on record to split by.
    const other = tallies.get(OTHER);
    const unsplit = recorded > 0 ? portion(other) : revenue;
    if (other || unsplit > 0) {
      const label = inView.length > 1 ? `Other ${module.name} work` : "Other work";
      rows.push(rowFrom(`${module.id}:${OTHER}`, label, module.id, unsplit, other));
    }
  }
  return { dimension, serviceName, ...withShares(rows) };
}

export interface MixSlice {
  key: string;
  label: string;
  value: number;
  color: string;
}

const RANKED = [chartColor(0), chartColor(3), chartColor(4), chartColor(1)];
const REST = chartColor(2);
const MAX_SLICES = 5;

/** Donut slices: industries in their own colours; services ranked, the tail folded into "Other". */
export function mixSlices(split: ServiceSplit, modules: readonly IndustryModule[]): MixSlice[] {
  const rows = split.rows.filter((row) => row.revenue > 0);
  if (split.dimension === "industry") {
    return rows.map((row) => ({
      key: row.key,
      label: row.label,
      value: row.revenue,
      color: modules.find((module) => module.id === row.moduleId)?.tone.color ?? REST,
    }));
  }
  const named = rows.filter((row) => !row.key.endsWith(`:${OTHER}`));
  const rest = rows.filter((row) => row.key.endsWith(`:${OTHER}`)).reduce((sum, row) => sum + row.revenue, 0);
  const room = rest > 0 || named.length > MAX_SLICES ? MAX_SLICES - 1 : MAX_SLICES;
  const head = named.slice(0, room).map((row, index) => ({
    key: row.key,
    label: row.label,
    value: row.revenue,
    color: RANKED[index] ?? REST,
  }));
  const tail = rest + named.slice(room).reduce((sum, row) => sum + row.revenue, 0);
  return tail > 0 ? [...head, { key: OTHER, label: "Other", value: tail, color: REST }] : head;
}

export interface ExpenseSlice {
  category: ExpenseCategory;
  label: string;
  /** The period's costs in this category. */
  value: number;
  share: number;
}

export interface ExpenseSplit {
  slices: ExpenseSlice[];
  /** Expenses on record the proportions come from. */
  sample: number;
  /** "period" when the period's own expenses were enough, else every expense on record. */
  window: "period" | "recent";
}

/** Expenses a period needs on record before its own mix is trusted over the long-run one. */
const MIN_EXPENSES = 12;

/** The period's costs split by the expense categories on record. */
export function expenseSplit(
  expenses: readonly Expense[],
  range: { start: Date; end: Date },
  costs: number,
): ExpenseSplit {
  const valid = expenses.filter((expense) => expense.status !== "rejected" && expense.amount > 0);
  const from = range.start.getTime();
  const to = range.end.getTime();
  const inPeriod = valid.filter((expense) => {
    const at = Date.parse(expense.date);
    return at >= from && at <= to;
  });
  const window = inPeriod.length >= MIN_EXPENSES ? "period" : "recent";
  const sample = window === "period" ? inPeriod : valid;
  const byCategory = new Map<ExpenseCategory, number>();
  for (const expense of sample) byCategory.set(expense.category, (byCategory.get(expense.category) ?? 0) + expense.amount);
  const recorded = [...byCategory.values()].reduce((sum, value) => sum + value, 0);
  const slices = [...byCategory.entries()]
    .map(([category, amount]) => ({
      category,
      label: EXPENSE_CATEGORY[category].label,
      value: recorded > 0 ? (costs * amount) / recorded : 0,
      share: ratio(amount, recorded),
    }))
    .filter((slice) => slice.value > 0)
    .toSorted((a, b) => b.value - a.value);
  return { slices: folded(slices), sample: sample.length, window };
}

/** Categories listed before the small ones fold into "Other". */
const MAX_EXPENSE_ROWS = 7;

function folded(slices: ExpenseSlice[]): ExpenseSlice[] {
  if (slices.length <= MAX_EXPENSE_ROWS) return slices;
  const head = slices.filter((slice) => slice.category !== "other").slice(0, MAX_EXPENSE_ROWS - 1);
  const tail = slices.filter((slice) => !head.includes(slice));
  return [
    ...head,
    {
      category: "other",
      label: EXPENSE_CATEGORY.other.label,
      value: tail.reduce((sum, slice) => sum + slice.value, 0),
      share: tail.reduce((sum, slice) => sum + slice.share, 0),
    },
  ];
}

export interface CustomerRow {
  customer: Customer;
  revenue: number;
  jobs: number;
  lastJobAt: string;
  moduleIds: ModuleId[];
}

export interface TopCustomers {
  rows: CustomerRow[];
  /** Revenue of every completed job on record — what each row's share is of. */
  total: number;
  /** Customers with completed work on record. */
  customers: number;
}

/** Customers by the revenue of their completed jobs on record. */
export function topCustomers(
  jobs: readonly Job[],
  customerById: (id: string | undefined) => Customer | undefined,
  limit = 8,
): TopCustomers {
  const rows = new Map<string, CustomerRow>();
  let total = 0;
  for (const job of completedJobs(jobs)) {
    total += job.revenue;
    const customer = customerById(job.customerId);
    if (!customer) continue;
    const row = rows.get(customer.id) ?? { customer, revenue: 0, jobs: 0, lastJobAt: "", moduleIds: [] };
    row.revenue += job.revenue;
    row.jobs += 1;
    if (!row.lastJobAt || Date.parse(job.completedAt ?? "") > Date.parse(row.lastJobAt)) row.lastJobAt = job.completedAt ?? "";
    if (!row.moduleIds.includes(job.moduleId)) row.moduleIds.push(job.moduleId);
    rows.set(customer.id, row);
  }
  return {
    rows: [...rows.values()]
      .toSorted((a, b) => b.revenue - a.revenue || b.jobs - a.jobs || a.customer.name.localeCompare(b.customer.name))
      .slice(0, limit),
    total,
    customers: rows.size,
  };
}

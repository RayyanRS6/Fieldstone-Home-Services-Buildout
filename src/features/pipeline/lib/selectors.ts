/**
 * Pure pipeline maths: grouping, filtering, card states and the summary strip.
 * No React here, so the board, the list and the lead sheet agree on every number.
 */
import { OPEN_STAGE_IDS, PIPELINE_STAGES, STAGE_BY_ID } from "@/data/pipeline";
import type { Lead, LeadSource, LeadStageId, ModuleId, Priority } from "@/types";

/** Ordered lead ids per stage — what a board renders. */
export type StageColumns = Record<LeadStageId, string[]>;

/** A lead sitting in an open stage longer than this is stale. */
const STALE_AFTER_DAYS = 7;

/** Win rate looks back this far. */
const WIN_RATE_WINDOW_DAYS = 90;
/** Recent wins: a rolling window, so the figure means something on the 2nd of a month too. */
const RECENT_WIN_DAYS = 30;

export function isOpenStage(stage: LeadStageId): boolean {
  return OPEN_STAGE_IDS.includes(stage);
}

export function isStageId(value: unknown): value is LeadStageId {
  return typeof value === "string" && value in STAGE_BY_ID;
}

/** Column order: the stored position, then newest first for ties. */
function byOrder(a: Lead, b: Lead): number {
  return a.order - b.order || b.createdAt.localeCompare(a.createdAt);
}

/** Lead ids per stage, each column in its stored order. */
export function groupIds(leads: readonly Lead[]): StageColumns {
  const columns = Object.fromEntries(PIPELINE_STAGES.map((stage) => [stage.id, [] as string[]])) as StageColumns;
  for (const lead of [...leads].sort(byOrder)) columns[lead.stage].push(lead.id);
  return columns;
}

/* ── filters ──────────────────────────────────────────────────────────── */

export interface PipelineFilters {
  query: string;
  moduleId: ModuleId | "all";
  ownerId: string;
  priority: Priority | "all";
  source: LeadSource | "all";
}

export const NO_FILTERS: PipelineFilters = { query: "", moduleId: "all", ownerId: "all", priority: "all", source: "all" };

export function hasActiveFilters(filters: PipelineFilters): boolean {
  return (
    filters.query.trim() !== "" ||
    filters.moduleId !== "all" ||
    filters.ownerId !== "all" ||
    filters.priority !== "all" ||
    filters.source !== "all"
  );
}

/** Leads matching the toolbar: search covers the customer's name and the lead's title and service. */
export function filterLeads(
  leads: readonly Lead[],
  filters: PipelineFilters,
  customerName: (customerId: string) => string,
): Lead[] {
  const query = filters.query.trim().toLowerCase();
  return leads.filter((lead) => {
    if (filters.moduleId !== "all" && lead.moduleId !== filters.moduleId) return false;
    if (filters.ownerId !== "all" && lead.ownerId !== filters.ownerId) return false;
    if (filters.priority !== "all" && lead.priority !== filters.priority) return false;
    if (filters.source !== "all" && lead.source !== filters.source) return false;
    if (!query) return true;
    return (
      customerName(lead.customerId).toLowerCase().includes(query) ||
      lead.title.toLowerCase().includes(query) ||
      lead.serviceCategory.toLowerCase().includes(query)
    );
  });
}

/* ── card states ──────────────────────────────────────────────────────── */

/**
 * The local calendar day a moment falls on, as a day count — date-fns' `differenceInCalendarDays` is the
 * difference of two of these. Every card and the summary strip ask this of every open lead on each render
 * (date-fns builds and normalises Date objects per call), always of the same few moments (the clock, each
 * lead's dates), so the answers are kept.
 */
const DAYS = new Map<number, number>();
function calendarDay(ms: number): number {
  let day = DAYS.get(ms);
  if (day === undefined) {
    const date = new Date(ms);
    day = Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
    if (DAYS.size > 4096) DAYS.clear();
    DAYS.set(ms, day);
  }
  return day;
}

/** Whole calendar days from `earlier` to `later` (local time), like date-fns' `differenceInCalendarDays`. */
function calendarDaysBetween(later: number, earlier: number): number {
  return calendarDay(later) - calendarDay(earlier);
}

export function daysInStage(lead: Pick<Lead, "stageEnteredAt">, now: number): number {
  return Math.max(0, calendarDaysBetween(now, Date.parse(lead.stageEnteredAt)));
}

export function isStale(lead: Pick<Lead, "stage" | "stageEnteredAt">, now: number): boolean {
  return isOpenStage(lead.stage) && daysInStage(lead, now) > STALE_AFTER_DAYS;
}

export type DueTone = "overdue" | "today" | "upcoming";

export interface NextActionView {
  label: string;
  /** "Today" · "Tomorrow" · "Fri" · "Dec 12" · "Yesterday" · "3d overdue" */
  due: string;
  tone: DueTone;
}

const WEEKDAY = new Intl.DateTimeFormat("en-US", { weekday: "short" });
const MONTH_DAY = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });

/** The card's "Call back · Today" chip. Closed leads have nothing left to do. */
export function nextActionView(lead: Pick<Lead, "stage" | "nextAction">, now: number): NextActionView | undefined {
  const action = lead.nextAction;
  if (!action || !action.label.trim() || !isOpenStage(lead.stage)) return undefined;
  const due = Date.parse(action.dueAt);
  const days = calendarDaysBetween(due, now);
  if (days < -1) return { label: action.label, due: `${-days}d overdue`, tone: "overdue" };
  if (days === -1) return { label: action.label, due: "Yesterday", tone: "overdue" };
  if (days === 0) return { label: action.label, due: "Today", tone: "today" };
  if (days === 1) return { label: action.label, due: "Tomorrow", tone: "upcoming" };
  if (days < 7) return { label: action.label, due: WEEKDAY.format(due), tone: "upcoming" };
  return { label: action.label, due: MONTH_DAY.format(due), tone: "upcoming" };
}

/* ── where a drop lands in the full column ────────────────────────────── */

/**
 * With search or filters on, a column shows only some of its leads. The drop
 * position is resolved against the whole column: just below the nearest
 * visible card above the drop, else just above the nearest one below it, else
 * the top.
 *
 * @param fullColumn every lead id of the target stage in stored order
 * @param visible    the visible ids of the target column after the drop, the dragged id included
 */
export function resolveDropIndex(fullColumn: readonly string[], visible: readonly string[], activeId: string): number {
  const rest = fullColumn.filter((id) => id !== activeId);
  const at = visible.indexOf(activeId);
  if (at === -1) return 0;
  for (let i = at - 1; i >= 0; i--) {
    const index = rest.indexOf(visible[i]);
    if (index !== -1) return index + 1;
  }
  for (let i = at + 1; i < visible.length; i++) {
    const index = rest.indexOf(visible[i]);
    if (index !== -1) return index;
  }
  return 0;
}

/* ── totals ───────────────────────────────────────────────────────────── */

export interface StageTotal {
  count: number;
  value: number;
}

export function totalOf(ids: readonly string[], leadById: ReadonlyMap<string, Lead>): StageTotal {
  let value = 0;
  for (const id of ids) value += leadById.get(id)?.value ?? 0;
  return { count: ids.length, value };
}

export interface PipelineSummary {
  openCount: number;
  openValue: number;
  /** Open value × each stage's win probability. */
  weightedValue: number;
  /** Leads won in the last 30 days. */
  wonRecently: StageTotal;
  /** won ÷ (won + lost) over the last 90 days; undefined when nothing was decided. */
  winRate: number | undefined;
  /** Won + lost in the last 90 days. */
  decided: number;
  /** Mean days the open leads have sat in their stage; undefined without open leads. */
  avgDaysInStage: number | undefined;
  staleCount: number;
}

export function summarize(leads: readonly Lead[], now: number): PipelineSummary {
  let openCount = 0;
  let openValue = 0;
  let weightedValue = 0;
  let stageDays = 0;
  let staleCount = 0;
  const wonRecently: StageTotal = { count: 0, value: 0 };
  let won90 = 0;
  let lost90 = 0;
  const windowStart = now - WIN_RATE_WINDOW_DAYS * 86_400_000;
  const recentStart = now - RECENT_WIN_DAYS * 86_400_000;

  for (const lead of leads) {
    if (isOpenStage(lead.stage)) {
      openCount += 1;
      openValue += lead.value;
      weightedValue += lead.value * STAGE_BY_ID[lead.stage].probability;
      const days = daysInStage(lead, now);
      stageDays += days;
      if (days > STALE_AFTER_DAYS) staleCount += 1;
      continue;
    }
    const decidedAt = Date.parse(lead.stageEnteredAt);
    if (lead.stage === "won" && decidedAt >= recentStart) {
      wonRecently.count += 1;
      wonRecently.value += lead.value;
    }
    if (decidedAt >= windowStart) {
      if (lead.stage === "won") won90 += 1;
      else lost90 += 1;
    }
  }

  const decided = won90 + lost90;
  return {
    openCount,
    openValue,
    weightedValue,
    wonRecently,
    winRate: decided > 0 ? won90 / decided : undefined,
    decided,
    avgDaysInStage: openCount > 0 ? stageDays / openCount : undefined,
    staleCount,
  };
}

/**
 * Pure derivations for the automations screen: runs found in the sync log, a
 * 30-day run series per workflow, page totals and the list filters.
 */
import { addDays, differenceInCalendarDays, parseISO, startOfDay } from "date-fns";
import { isHolidayDate } from "@/lib/calendar";
import type { Automation, AutomationCategory, Conversation, Message, SyncEvent } from "@/types";
import { type LifecycleNodeId, lifecycleNodeOf } from "./lifecycle";
import { messagesPerRun } from "./meta";

export const SERIES_DAYS = 30;

/** Office minutes one automated message saves: looking up the contact, writing it, sending it. */
const MINUTES_PER_MESSAGE = 4;

/* ── runs in the sync log ──────────────────────────────────────────────── */

export interface WorkflowRun {
  id: string;
  at: string;
  /** The contact it ran for. */
  who: string;
  event: SyncEvent;
}

// Written by the store and the generator alike: “Instant lead response” started for Dana Whitfield
const RUN_SUMMARY = /^“(.+)” started for (.+)$/;

/** Workflow runs in the sync log by GoHighLevel workflow name, newest first (the log's own order). */
export function runsByWorkflow(syncEvents: readonly SyncEvent[]): Map<string, WorkflowRun[]> {
  const byName = new Map<string, WorkflowRun[]>();
  for (const event of syncEvents) {
    if (event.entity !== "workflow" || event.action !== "Workflow triggered") continue;
    const match = RUN_SUMMARY.exec(event.summary);
    if (!match) continue;
    const run: WorkflowRun = { id: event.id, at: event.at, who: match[2], event };
    const list = byName.get(match[1]);
    if (list) list.push(run);
    else byName.set(match[1], [run]);
  }
  return byName;
}

/* ── a 30-day series from a 30-day count ───────────────────────────────── */

/** mulberry32 seeded from a string: the same workflow always gets the same shape. */
function seededRandom(seed: string): () => number {
  let hash = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i += 1) {
    hash = Math.imul(hash ^ seed.charCodeAt(i), 3432918353);
    hash = (hash << 13) | (hash >>> 19);
  }
  let state = hash >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Sunday … Saturday: homeowners and crews are quieter at weekends. */
const WEEKDAY_WEIGHT = [0.3, 1, 1, 1, 1, 0.95, 0.55];

export interface SeriesInput {
  automation: Automation;
  /** Runs triggered in this session (after the workspace was generated): they land on today. */
  liveRuns: number;
  /** The last run before this session, if known. Nothing is drawn after it. */
  seededLastRunAt?: string;
  now: Date;
}

/**
 * Runs per day for the last 30 days, oldest first, summing to `runs30d`:
 * spread deterministically over the days up to the last run, quieter at
 * weekends, with this session's runs on today.
 */
export function dailyRuns({ automation, liveRuns, seededLastRunAt, now }: SeriesInput): number[] {
  const series = Array.from({ length: SERIES_DAYS }, () => 0);
  const total = Math.max(0, Math.round(automation.runs30d));
  if (total === 0) return series;
  const live = Math.min(Math.max(0, liveRuns), total);
  const seeded = total - live;
  const first = addDays(startOfDay(now), -(SERIES_DAYS - 1));

  // Where the seeded runs stop: the day of the last one when it is known; otherwise today — or
  // yesterday once this session has run it, so today shows exactly what was just triggered.
  const knownIndex = seededLastRunAt ? differenceInCalendarDays(parseISO(seededLastRunAt), first) : -1;
  const known = knownIndex >= 0 && knownIndex < SERIES_DAYS;
  const lastIndex = known ? knownIndex : live > 0 ? SERIES_DAYS - 2 : SERIES_DAYS - 1;

  if (seeded > 0) {
    const random = seededRandom(automation.id);
    const weights = Array.from({ length: lastIndex + 1 }, (_, i) => {
      const day = addDays(first, i);
      // Drawn on every day, so a holiday doesn't reshuffle the others. Nothing runs on one: the business is closed,
      // and the period engine the 30-day counts follow has no leads, visits or jobs on it either.
      const jitter = 0.45 + random();
      return isHolidayDate(day) ? 0 : jitter * WEEKDAY_WEIGHT[day.getDay()];
    });
    let sum = weights.reduce((a, b) => a + b, 0);
    // Only a last run on the window's first day, and that day a holiday, leaves nothing to weigh: it all lands there.
    if (sum === 0) {
      weights[lastIndex] = 1;
      sum = 1;
    }
    const exact = weights.map((weight) => (weight / sum) * seeded);
    const counts = exact.map((value) => Math.floor(value));
    // Largest remainder, so the days add up to exactly the month's count.
    let left = seeded - counts.reduce((a, b) => a + b, 0);
    const byRemainder = exact
      .map((value, index) => ({ index, rest: value - Math.floor(value) }))
      .sort((a, b) => b.rest - a.rest || a.index - b.index);
    for (const { index } of byRemainder) {
      if (left <= 0) break;
      counts[index] += 1;
      left -= 1;
    }
    // The day of the last run had at least that run.
    if (known && counts[lastIndex] === 0) {
      const busiest = counts.indexOf(Math.max(...counts));
      counts[busiest] -= 1;
      counts[lastIndex] += 1;
    }
    counts.forEach((count, index) => {
      series[index] = count;
    });
  }
  series[SERIES_DAYS - 1] += live;
  return series;
}

/**
 * Rolling 7-day totals, one per finished day from the seventh on: the weekly
 * volume a sparkline should show, without the weekday zig-zag of small daily
 * counts. Today is left out — half a day would always read as a drop.
 */
export function trendOf(series: readonly number[], window = 7): number[] {
  const days = series.slice(0, -1);
  const totals: number[] = [];
  let sum = 0;
  days.forEach((value, index) => {
    sum += value;
    if (index >= window) sum -= days[index - window];
    if (index >= window - 1) totals.push(sum);
  });
  return totals;
}

/** Element-wise sum of equally long series. */
export function sumSeries(list: readonly (readonly number[])[]): number[] {
  const total = Array.from({ length: SERIES_DAYS }, () => 0);
  for (const series of list) series.forEach((value, index) => (total[index] += value));
  return total;
}

/** Day labels for a 30-day series ending today: "Nov 4" … "Dec 3". */
export function seriesDays(now: Date): Date[] {
  const first = addDays(startOfDay(now), -(SERIES_DAYS - 1));
  return Array.from({ length: SERIES_DAYS }, (_, index) => addDays(first, index));
}

/* ── success ───────────────────────────────────────────────────────────── */

/** The last 30 days' runs that went through, in whole runs: 95% of 2 runs is not something a log can show. */
export function succeededRuns(automation: Automation): number {
  return Math.round(automation.runs30d * automation.successRate);
}

/** Share of the last 30 days' runs that went through; undefined before the first run. */
export function successShare(automation: Automation): number | undefined {
  return automation.runs30d > 0 ? succeededRuns(automation) / automation.runs30d : undefined;
}

/* ── page totals ───────────────────────────────────────────────────────── */

export interface AutomationTotals {
  total: number;
  enabled: number;
  /** Runs in the last 30 days, paused workflows included (they ran before they were paused). */
  runs: number;
  /** Weighted by runs; undefined when nothing has run (a new workflow's rate is a placeholder). */
  successRate?: number;
  failedRuns: number;
  /** Texts and emails sent by those runs (estimated from each workflow's steps). */
  messages: number;
  hoursSaved: number;
}

export function automationTotals(automations: readonly Automation[]): AutomationTotals {
  let enabled = 0;
  let runs = 0;
  let succeeded = 0;
  let messages = 0;
  for (const automation of automations) {
    if (automation.enabled) enabled += 1;
    runs += automation.runs30d;
    succeeded += succeededRuns(automation);
    messages += automation.runs30d * messagesPerRun(automation.steps);
  }
  const sent = Math.round(messages);
  return {
    total: automations.length,
    enabled,
    runs,
    successRate: runs > 0 ? succeeded / runs : undefined,
    failedRuns: runs - succeeded,
    messages: sent,
    hoursSaved: Math.round((sent * MINUTES_PER_MESSAGE) / 60),
  };
}

/* ── list filters ──────────────────────────────────────────────────────── */

export interface ListFilters {
  category: AutomationCategory | "all";
  query: string;
  showPaused: boolean;
  node: LifecycleNodeId | null;
}

export const DEFAULT_FILTERS: ListFilters = { category: "all", query: "", showPaused: true, node: null };

function searchText(automation: Automation): string {
  return [
    automation.name,
    automation.description,
    automation.trigger.label,
    automation.ghlWorkflowName,
    ...automation.steps.map((step) => step.label),
  ]
    .join(" ")
    .toLowerCase();
}

/** Whether a workflow passes the filters; `ignoreCategory` gives the counts on the category chips. */
export function matchesFilters(automation: Automation, filters: ListFilters, ignoreCategory = false): boolean {
  if (!ignoreCategory && filters.category !== "all" && automation.category !== filters.category) return false;
  if (!filters.showPaused && !automation.enabled) return false;
  if (filters.node && lifecycleNodeOf(automation.trigger) !== filters.node) return false;
  const query = filters.query.trim().toLowerCase();
  return query === "" || searchText(automation).includes(query);
}

export function hasActiveFilters(filters: ListFilters): boolean {
  return filters.category !== "all" || filters.query.trim() !== "" || !filters.showPaused || filters.node !== null;
}

/* ── the inbox ─────────────────────────────────────────────────────────── */

export interface SentMessage {
  conversation: Conversation;
  message: Message;
}

/** The newest message a workflow sent that sits in the inbox. */
export function latestSentMessage(conversations: readonly Conversation[], workflowName: string): SentMessage | undefined {
  let latest: SentMessage | undefined;
  for (const conversation of conversations) {
    for (const message of conversation.messages) {
      if (!message.automated || message.workflowName !== workflowName) continue;
      if (!latest || message.at > latest.message.at) latest = { conversation, message };
    }
  }
  return latest;
}

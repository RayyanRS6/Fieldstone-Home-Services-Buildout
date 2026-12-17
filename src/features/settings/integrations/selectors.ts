/**
 * Pure derivations for the integration center: scope checks, the sync log's
 * summary and filters, and the conflict lists. No React, no store.
 */
import { GHL_SCOPES } from "@/data/companies";
import type { GhlConnection, SyncConflict, SyncEntity, SyncEvent, SyncStatus } from "@/types";
import { SCOPE_AREAS, type ScopeArea } from "./constants";

/* ── connection ────────────────────────────────────────────────────────── */

/** GoHighLevel accepts requests: pushes and pulls run (healthy or not). */
export function isLive(status: GhlConnection["status"]): boolean {
  return status === "connected" || status === "degraded";
}

/** "pit-••••••••9f3c" — the token as we may show it. */
export function maskedToken(last4: string): string {
  return `pit-••••••••${last4}`;
}

/** The last four characters of a pasted token, for `tokenLast4`. */
export function tokenTail(token: string): string {
  return token.trim().slice(-4).toLowerCase();
}

/** A pasted value that could be a Private Integration Token: no spaces, long enough to be one. */
export function isPlausibleToken(token: string): boolean {
  const value = token.trim();
  return value.length >= 8 && !/\s/.test(value);
}

/** A GoHighLevel location ID: 10–40 letters and digits. */
export function isPlausibleLocationId(id: string): boolean {
  return /^[A-Za-z0-9]{10,40}$/.test(id.trim());
}

/** A round-trip time near the connection's usual latency. */
export function sampleLatency(avgMs: number): number {
  const base = avgMs > 0 ? avgMs : 220;
  return Math.round(base * (0.82 + Math.random() * 0.32));
}

export interface ScopeAreaCheck {
  area: ScopeArea;
  /** The scopes the platform asks for in this area. */
  required: string[];
  missing: string[];
  /** "Read & write" · "Read only" — what the granted scopes allow. */
  access: string;
}

function scopeAreaOf(scope: string): string {
  return scope.split(/[./]/)[0] ?? scope;
}

/** For each area, which of the scopes Fieldstone asks for (`GHL_SCOPES`) the token is missing. */
export function checkScopes(granted: readonly string[]): ScopeAreaCheck[] {
  const have = new Set(granted);
  return SCOPE_AREAS.map((area) => {
    const required = GHL_SCOPES.filter((scope) => scopeAreaOf(scope) === area.id);
    const missing = required.filter((scope) => !have.has(scope));
    const held = required.filter((scope) => have.has(scope));
    const canWrite = held.some((scope) => scope.endsWith(".write"));
    const canRead = held.some((scope) => scope.endsWith(".readonly"));
    const access = canWrite && canRead ? "Read & write" : canWrite ? "Write only" : canRead ? "Read only" : "No access";
    return { area, required, missing, access };
  });
}

/* ── sync log ──────────────────────────────────────────────────────────── */

/** A push saved while GoHighLevel was unreachable: it waits for the connection, it did not fail. */
export function isQueued(event: SyncEvent): boolean {
  return event.status === "failed" && event.detail.endsWith("· queued");
}

/** The latest request GoHighLevel refused with a 401 — "GoHighLevel rejected the integration token". */
export function lastAuthFailure(events: SyncEvent[]): SyncEvent | undefined {
  return events.find((event) => event.status === "failed" && event.detail.endsWith("· 401"));
}

export interface WindowSummary {
  synced: number;
  retrying: number;
  failed: number;
  /** Of the failed events, the pushes waiting for the connection (`isQueued`). */
  queued: number;
  conflicts: number;
  inFlight: number;
  /** Synced ÷ settled events; undefined when nothing settled in the window. */
  successRate: number | undefined;
}

/** What happened since `sinceMs`: the "last 24 hours" line above the log. */
export function summarizeSince(events: SyncEvent[], sinceMs: number): WindowSummary {
  const summary: WindowSummary = {
    synced: 0,
    retrying: 0,
    failed: 0,
    queued: 0,
    conflicts: 0,
    inFlight: 0,
    successRate: undefined,
  };
  for (const event of events) {
    if (Date.parse(event.at) < sinceMs) continue;
    if (event.status === "success") summary.synced += 1;
    else if (event.status === "retrying") summary.retrying += 1;
    else if (event.status === "failed") {
      summary.failed += 1;
      if (isQueued(event)) summary.queued += 1;
    } else if (event.status === "conflict") summary.conflicts += 1;
    else summary.inFlight += 1;
  }
  const settled = summary.synced + summary.retrying + summary.failed + summary.conflicts;
  summary.successRate = settled > 0 ? summary.synced / settled : undefined;
  return summary;
}

/**
 * A row's status as the log names it. While GoHighLevel is offline a queued push reads "queued" — it is waiting,
 * not failing (`SyncEventBadge`) — and anything else that failed, such as the "Connection lost · 401" that cut
 * the link, stays "failed".
 */
export type LogStatus = SyncStatus | "queued";

export function logStatus(event: SyncEvent, offline: boolean): LogStatus {
  return offline && isQueued(event) ? "queued" : event.status;
}

export type LogStatusFilter = "all" | LogStatus;
export type LogDirectionFilter = "all" | SyncEvent["direction"];

export interface LogFilters {
  status: LogStatusFilter;
  entity: SyncEntity | "all";
  direction: LogDirectionFilter;
  query: string;
}

export const NO_FILTERS: LogFilters = { status: "all", entity: "all", direction: "all", query: "" };

function matchesQuery(event: SyncEvent, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [event.summary, event.action, event.detail, event.error ?? ""].some((text) => text.toLowerCase().includes(q));
}

export interface FilteredLog {
  rows: SyncEvent[];
  /** Per status as the log names it (`logStatus`), among the events the other filters keep — the chips' counts. */
  counts: Record<LogStatus, number>;
  /** Events the other filters keep, whatever their status. */
  total: number;
}

/** `offline`: GoHighLevel is disconnected or not connected yet, so queued pushes count apart from failures. */
export function filterLog(events: SyncEvent[], filters: LogFilters, offline: boolean): FilteredLog {
  const counts: Record<LogStatus, number> = { syncing: 0, success: 0, retrying: 0, failed: 0, queued: 0, conflict: 0 };
  const rows: SyncEvent[] = [];
  let total = 0;
  for (const event of events) {
    if (filters.entity !== "all" && event.entity !== filters.entity) continue;
    if (filters.direction !== "all" && event.direction !== filters.direction) continue;
    if (!matchesQuery(event, filters.query)) continue;
    const status = logStatus(event, offline);
    total += 1;
    counts[status] += 1;
    if (filters.status === "all" || status === filters.status) rows.push(event);
  }
  return { rows, counts, total };
}

/* ── conflicts ─────────────────────────────────────────────────────────── */

export type ConflictEvent = SyncEvent & { conflict: SyncConflict };

function hasConflict(event: SyncEvent): event is ConflictEvent {
  return event.conflict !== undefined;
}

/** Clashes waiting for a person, newest first. */
export function openConflicts(events: SyncEvent[]): ConflictEvent[] {
  return events.filter(hasConflict).filter((event) => event.status === "conflict" && !event.conflict.resolved);
}

/** Clashes someone already settled, newest first. */
export function resolvedConflicts(events: SyncEvent[]): ConflictEvent[] {
  return events.filter(hasConflict).filter((event) => event.conflict.resolved !== undefined);
}

/** Which side changed last; "same" when both changed in the same minute. */
export function newerSide(conflict: SyncConflict): "app" | "ghl" | "same" {
  const app = Date.parse(conflict.appUpdatedAt);
  const ghl = Date.parse(conflict.ghlUpdatedAt);
  if (Math.abs(app - ghl) < 60_000) return "same";
  return app > ghl ? "app" : "ghl";
}

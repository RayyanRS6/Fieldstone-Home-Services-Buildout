/** Pieces of the sync log: the 24-hour bar, one event's details and the row cells. */
import { ChevronRightIcon, RotateCwIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { SyncDirectionIcon } from "@/components/shared/ghl";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { SYNC_ENTITY } from "@/data/labels";
import { dateTime, number, percent, relativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { SyncEvent } from "@/types";
import { isQueued, type WindowSummary } from "./selectors";

/* ── 24-hour summary ───────────────────────────────────────────────────── */

/**
 * "212 synced · 1 retrying · 2 failed" — the parts that are not zero, synced always first. Numbers never wrap away
 * from their word. Offline, the pushes waiting for the connection read "queued" and only real failures (a rejected
 * token) "failed".
 */
export function describeWindow(summary: WindowSummary, offline: boolean): string {
  const queued = offline ? summary.queued : 0;
  const failed = summary.failed - queued;
  const parts = [
    `${number(summary.synced)} synced`,
    summary.retrying > 0 && `${number(summary.retrying)} retrying`,
    queued > 0 && `${number(queued)} queued`,
    failed > 0 && `${number(failed)} failed`,
    summary.conflicts > 0 && `${number(summary.conflicts)} ${summary.conflicts === 1 ? "conflict" : "conflicts"}`,
  ].filter(Boolean);
  const total = summary.synced + summary.retrying + summary.failed + summary.conflicts + summary.inFlight;
  if (total === 0) return "No sync activity in the last 24 hours";
  // While offline nothing can sync, so lead with what is waiting rather than a row of zeros.
  if (offline && summary.synced === 0) return parts.slice(1).join(" · ");
  return parts.join(" · ");
}

/**
 * A small stacked bar of the window's outcomes with the success rate beside it.
 * Not shown while GoHighLevel is offline — a "0% synced" would only alarm.
 */
export function SuccessBar({ summary, offline }: { summary: WindowSummary; offline: boolean }): ReactElement | null {
  const settled = summary.synced + summary.retrying + summary.failed + summary.conflicts;
  if (offline || settled === 0 || summary.successRate === undefined) return null;
  const segments = [
    { key: "synced", value: summary.synced, className: "bg-success" },
    { key: "retrying", value: summary.retrying + summary.conflicts, className: "bg-warning" },
    { key: "failed", value: summary.failed, className: "bg-destructive" },
  ].filter((segment) => segment.value > 0);
  const rate = summary.successRate;
  const label = `${percent(rate, rate < 1 && rate > 0.99 ? 1 : 0)} synced`;
  return (
    <span className="flex items-center gap-2" title={`${label} in the last 24 hours`}>
      <span aria-hidden="true" className="flex h-1.5 w-16 overflow-hidden rounded-full bg-muted sm:w-24">
        {segments.map((segment) => (
          <span
            className={cn("h-full transition-[flex-grow] duration-300 ease-(--ease-out-quint)", segment.className)}
            key={segment.key}
            style={{ flexGrow: segment.value }}
          />
        ))}
      </span>
      <span className="nums whitespace-nowrap text-muted-foreground text-xs">{label}</span>
    </span>
  );
}

/* ── one event ─────────────────────────────────────────────────────────── */

/** The expanded part of a row: the request, the outcome and where it went. */
export function EventDetail({ event, offline }: { event: SyncEvent; offline: boolean }): ReactElement {
  const rows: { label: string; value: ReactNode; className?: string }[] = [
    { label: "Request", value: event.detail, className: "break-all font-mono" },
  ];
  if (event.error) {
    rows.push({
      label: isQueued(event) && offline ? "Waiting" : "Error",
      value: event.error,
      className: isQueued(event) ? "text-foreground" : "text-destructive-foreground",
    });
  }
  if (event.conflict) {
    const { field, appValue, ghlValue, resolved } = event.conflict;
    rows.push({
      label: "Conflict",
      value: `${field}: “${appValue}” in Fieldstone, “${ghlValue}” in GoHighLevel${
        resolved ? ` · kept ${resolved === "app" ? "Fieldstone’s" : "GoHighLevel’s"}` : ""
      }`,
    });
  }
  rows.push(
    { label: "Direction", value: event.direction === "push" ? "Fieldstone → GoHighLevel" : "GoHighLevel → Fieldstone" },
    { label: "When", value: dateTime(event.at), className: "nums" },
    { label: "Event ID", value: event.id, className: "break-all font-mono" },
  );
  return (
    <dl
      className="mt-1 mb-2 grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 rounded-lg bg-muted/72 px-3 py-2.5 text-xs leading-4 motion-safe:animate-fade-in"
      data-row-click="ignore"
    >
      {rows.map((row) => (
        <div className="contents" key={row.label}>
          <dt className="text-muted-foreground">{row.label}</dt>
          <dd className={cn("min-w-0 whitespace-normal", row.className)}>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ExpandButton({
  expanded,
  onToggle,
}: {
  expanded: boolean;
  onToggle: () => void;
}): ReactElement {
  const label = expanded ? "Hide details" : "Show details";
  return (
    <Tooltip>
      <TooltipTrigger
        render={<Button aria-expanded={expanded} aria-label={label} onClick={onToggle} size="icon-xs" variant="ghost" />}
      >
        <ChevronRightIcon
          className={cn("transition-transform duration-200 ease-(--ease-out-quint)", expanded && "rotate-90")}
        />
      </TooltipTrigger>
      <TooltipPopup>{label}</TooltipPopup>
    </Tooltip>
  );
}

/** "4m ago", with the exact time on hover; `fresh` marks a row that just arrived (the table tints it). */
export function EventTime({ at, fresh }: { at: string; fresh: boolean }): ReactElement {
  return (
    <Tooltip>
      <TooltipTrigger
        data-fresh={fresh || undefined}
        render={<time className="nums whitespace-nowrap text-[13px] text-muted-foreground" dateTime={at} />}
      >
        {relativeTime(at)}
      </TooltipTrigger>
      <TooltipPopup>{dateTime(at)}</TooltipPopup>
    </Tooltip>
  );
}

export function DirectionTile({ direction }: { direction: SyncEvent["direction"] }): ReactElement {
  return (
    <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted">
      <SyncDirectionIcon className="size-3.5" direction={direction} />
    </span>
  );
}

export function EventSummary({ event }: { event: SyncEvent }): ReactElement {
  return (
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="truncate text-sm leading-5" title={event.summary}>
        {event.summary}
      </span>
      <span className="truncate text-muted-foreground text-xs leading-4">
        {SYNC_ENTITY[event.entity]} · {event.action}
      </span>
    </span>
  );
}

export function Duration({ event }: { event: SyncEvent }): ReactElement {
  const shown = event.durationMs > 0 && event.status !== "syncing";
  return (
    <span className={cn("nums whitespace-nowrap text-[13px]", shown ? "text-foreground" : "text-muted-foreground")}>
      {shown ? `${number(event.durationMs)} ms` : "—"}
    </span>
  );
}

export interface RowActionProps {
  event: SyncEvent;
  offline: boolean;
  onRetry: (event: SyncEvent) => void;
  onResolve: () => void;
}

/** What a row offers: a retry for a failed push (while connected), the resolver for an open conflict. */
export function rowActionKind(event: SyncEvent, offline: boolean): "retry" | "resolve" | undefined {
  if (event.status === "failed" && !offline) return "retry";
  if (event.status === "conflict" && event.conflict && !event.conflict.resolved) return "resolve";
  return undefined;
}

export function RowAction({ event, offline, onRetry, onResolve }: RowActionProps): ReactElement | null {
  const kind = rowActionKind(event, offline);
  if (kind === "retry") {
    return (
      <Button data-testid="ghl-retry" onClick={() => onRetry(event)} size="xs" variant="outline">
        <RotateCwIcon aria-hidden="true" />
        Retry
      </Button>
    );
  }
  if (kind === "resolve") {
    return (
      <Button onClick={onResolve} size="xs" variant="outline">
        Resolve
      </Button>
    );
  }
  return null;
}

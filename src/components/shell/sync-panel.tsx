/**
 * Body of the GoHighLevel sync popover: the connection, what needs a person,
 * the latest sync events and "Sync now".
 */
import { CircleAlertIcon, PauseCircleIcon, PlugIcon, RefreshCwIcon, UnplugIcon } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { SyncDirectionIcon } from "@/components/shared/ghl";
import { GhlStatusBadge, SyncStatusBadge, ToneBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { SYNC_ENTITY } from "@/data/labels";
import { plural, relativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { type SyncStatusSummary, useCurrentCompany, useWorkspaceActions, useWorkspaceSlice } from "@/store";
import type { SyncEvent } from "@/types";

/** Events listed in the popover; the full log lives in Settings → Integrations. */
const RECENT_EVENTS = 6;

const EASE_OUT_QUINT = [0.22, 1, 0.36, 1] as const;

/** "1 conflict · 1 failed · 1 retrying automatically" — empty when nothing is pending. */
export function issueBreakdown({ conflicts, failed, retrying }: SyncStatusSummary): string {
  return [
    conflicts > 0 && plural(conflicts, "conflict"),
    failed > 0 && `${failed} failed`,
    retrying > 0 && `${retrying} retrying automatically`,
  ]
    .filter(Boolean)
    .join(" · ");
}

export interface SyncPanelProps {
  status: SyncStatusSummary;
  /** Called when a link inside the panel is followed, so the popover can close. */
  onNavigate: () => void;
}

export function SyncPanel({ status, onNavigate }: SyncPanelProps): ReactElement {
  const company = useCurrentCompany();
  const syncEvents = useWorkspaceSlice("syncEvents");
  const actions = useWorkspaceActions();
  const { ghl } = company;
  const offline = status.state === "disconnected" || status.state === "pending";
  const breakdown = issueBreakdown(status);
  const events = syncEvents.slice(0, RECENT_EVENTS);
  const integrations = paths.app.settingsIntegrations();
  // Conflicts wait in their own section; failed events are in the sync log.
  const issuesSection = paths.app.settingsIntegrations(status.conflicts > 0 ? "conflicts" : "sync-log");

  return (
    <div className="flex flex-col gap-4" data-slot="sync-panel">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-semibold text-sm">GoHighLevel</h2>
          <p className="truncate text-muted-foreground text-xs">{ghl.locationName}</p>
        </div>
        {status.paused && ghl.status !== "pending" ? (
          // Suspended: paused on purpose, as the pill says — not an outage, so no red "Disconnected" whatever the token.
          <ToneBadge dot size="sm" tone="neutral">
            Paused
          </ToneBadge>
        ) : (
          <GhlStatusBadge size="sm" status={ghl.status} />
        )}
      </header>

      {offline ? (
        <OfflineNotice paused={status.paused} state={status.state} />
      ) : (
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-xs">
          <dt className="text-muted-foreground">Pipeline</dt>
          <dd className="truncate">{ghl.pipelineName}</dd>
          <dt className="text-muted-foreground">Calendar</dt>
          <dd className="truncate">{ghl.calendarName}</dd>
          <dt className="text-muted-foreground">Last sync</dt>
          <dd className="nums">
            {status.state === "syncing" ? "Syncing now…" : status.lastSyncAt ? relativeTime(status.lastSyncAt) : "Never"}
          </dd>
        </dl>
      )}

      {breakdown && !offline && (
        <p
          className={cn(
            "flex items-start gap-2 rounded-xl px-3 py-2 text-xs",
            status.issues > 0
              ? "bg-warning/8 text-warning-foreground dark:bg-warning/16"
              : "bg-muted text-muted-foreground",
          )}
        >
          <CircleAlertIcon aria-hidden="true" className="mt-px size-3.5 shrink-0" />
          <span>{breakdown}</span>
        </p>
      )}

      {events.length > 0 && (
        <section aria-label="Recent sync activity" className="flex flex-col gap-1">
          <h3 className="font-medium text-muted-foreground text-xs">Recent activity</h3>
          <ul className="-mx-1 flex flex-col">
            <MotionConfig reducedMotion="user">
              <AnimatePresence initial={false} mode="popLayout">
                {events.map((event) => (
                  <motion.li
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-center gap-3 rounded-lg px-1 py-1.5"
                    exit={{ opacity: 0 }}
                    initial={{ opacity: 0, y: -6 }}
                    key={event.id}
                    layout="position"
                    transition={{ duration: 0.22, ease: EASE_OUT_QUINT }}
                  >
                    <SyncEventRow event={event} offline={offline} />
                  </motion.li>
                ))}
              </AnimatePresence>
            </MotionConfig>
          </ul>
        </section>
      )}

      <footer className="-mx-4 -mb-4 flex items-center justify-between gap-2 border-t px-4 py-3">
        {offline ? (
          <Button render={<Link onClick={onNavigate} to={integrations} />} size="sm" variant="outline">
            <PlugIcon />
            Review connection
          </Button>
        ) : (
          <Button
            // A ghost button's label lines up with the text above it, not its invisible box.
            className={cn(status.issues === 0 && "-ms-2.5")}
            render={<Link onClick={onNavigate} to={issuesSection} />}
            size="sm"
            variant={status.issues > 0 ? "outline" : "ghost"}
          >
            {status.issues > 0 ? `Review ${plural(status.issues, "issue")}` : "Open sync log"}
          </Button>
        )}
        <Button
          disabled={offline || status.state === "syncing"}
          onClick={() => actions.syncNow()}
          size="sm"
          title={
            status.paused
              ? "Sync resumes once the workspace is reactivated"
              : offline
                ? "Connect GoHighLevel to sync"
                : undefined
          }
          variant={offline ? "outline" : "default"}
        >
          <RefreshCwIcon className={cn(status.state === "syncing" && "motion-safe:animate-spin")} />
          {status.state === "syncing" ? "Syncing…" : "Sync now"}
        </Button>
      </footer>
    </div>
  );
}

function OfflineNotice({ state, paused }: { state: SyncStatusSummary["state"]; paused: boolean }): ReactElement {
  const disconnected = state === "disconnected";
  const Icon = paused ? PauseCircleIcon : UnplugIcon;
  return (
    <div className="flex items-start gap-3 rounded-xl bg-muted px-3 py-2.5">
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div className="flex flex-col gap-0.5 text-xs">
        <p className="font-medium text-foreground">
          {paused
            ? "Sync is paused while the workspace is suspended"
            : disconnected
              ? "The connection is down"
              : "GoHighLevel isn’t connected yet"}
        </p>
        <p className="text-pretty text-muted-foreground">
          {paused
            ? "Changes still save here and wait in a queue. They sync once the account is reactivated."
            : disconnected
              ? "Changes still save here and wait in a queue. They sync as soon as the connection is restored — Sync now is paused until then."
              : "Connect this company’s sub-account to sync contacts, opportunities and appointments both ways. Sync now turns on once it’s connected."}
        </p>
      </div>
    </div>
  );
}

/**
 * A sync event's outcome. While GoHighLevel is down or not connected yet a
 * push saved here is not lost — it waits for the connection — so it reads
 * "Queued", wherever the log is shown (this popover, Settings › Integrations,
 * the technician app's live panel). A request that really failed, such as the
 * "Connection lost · 401" that cut the link, still reads "Failed".
 */
export function SyncEventBadge({
  event,
  offline,
  className,
}: {
  event: SyncEvent;
  /** The connection is disconnected or still pending. */
  offline: boolean;
  className?: string;
}): ReactElement {
  // The store marks a push it could not send as queued: a failed event whose request ends "· queued".
  const queued = event.status === "failed" && event.detail.endsWith("· queued");
  return offline && queued ? (
    <ToneBadge className={className} dot size="sm" tone="neutral">
      Queued
    </ToneBadge>
  ) : (
    <SyncStatusBadge className={className} size="sm" status={event.status} />
  );
}

/** The inside of one sync-log row (the animated <li> lives in the list). */
function SyncEventRow({ event, offline }: { event: SyncEvent; offline: boolean }): ReactElement {
  return (
    <>
      <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted">
        <SyncDirectionIcon className="size-3.5" direction={event.direction} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] leading-5" title={event.summary}>
          {event.summary}
        </p>
        <p className="truncate text-muted-foreground text-xs leading-4">
          {SYNC_ENTITY[event.entity]}
          <span aria-hidden="true"> · </span>
          <time className="nums" dateTime={event.at}>
            {relativeTime(event.at)}
          </time>
        </p>
      </div>
      <SyncEventBadge event={event} offline={offline} />
    </>
  );
}

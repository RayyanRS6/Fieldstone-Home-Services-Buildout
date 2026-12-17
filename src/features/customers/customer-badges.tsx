import { ClockIcon, RefreshCwIcon } from "lucide-react";
import type { ReactElement } from "react";
import { ToneDot } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useCurrentCompany } from "@/store";
import type { ContactSync } from "./selectors";

/* ── Tags ──────────────────────────────────────────────────────────────── */

export interface TagListProps {
  tags: string[];
  /** Show at most this many, then "+N" with the rest in a tooltip. Omit to show all. */
  max?: number;
  /** Caps each chip, e.g. "max-w-28" in a table cell; a longer tag truncates. */
  chipClassName?: string;
  className?: string;
}

/** A customer's tags as quiet chips. Renders nothing when there are none. */
export function TagList({ tags, max, chipClassName, className }: TagListProps): ReactElement | null {
  if (tags.length === 0) return null;
  const shown = max === undefined ? tags : tags.slice(0, max);
  const hidden = tags.slice(shown.length);
  return (
    <span className={cn("flex min-w-0 flex-wrap items-center gap-1", className)}>
      {shown.map((tag) => (
        <Badge className={cn("max-w-full", chipClassName)} key={tag} title={tag} variant="secondary">
          <span className="truncate">{tag}</span>
        </Badge>
      ))}
      {hidden.length > 0 && (
        <Tooltip>
          <TooltipTrigger
            render={<Badge aria-label={`${hidden.length} more: ${hidden.join(", ")}`} className="nums" variant="outline" />}
          >
            +{hidden.length}
          </TooltipTrigger>
          <TooltipPopup>{hidden.join(" · ")}</TooltipPopup>
        </Tooltip>
      )}
    </span>
  );
}

/* ── Work in motion ────────────────────────────────────────────────────── */

export interface WorkBadgesProps {
  activeJobs: number;
  openLeads: number;
  /** "Job" / "Lead" under an "Open work" column header, instead of "Active job" / "Open lead". */
  compact?: boolean;
  className?: string;
}

function WorkBadge({
  count,
  tone,
  noun,
  adjective,
  compact,
}: {
  count: number;
  tone: "info" | "brand";
  noun: string;
  adjective: string;
  compact: boolean;
}): ReactElement {
  const full = count > 1 ? `${count} ${adjective} ${noun}s` : `${adjective.charAt(0).toUpperCase()}${adjective.slice(1)} ${noun}`;
  const short = count > 1 ? `${count} ${noun}s` : `${noun.charAt(0).toUpperCase()}${noun.slice(1)}`;
  return (
    <Badge title={compact ? full : undefined} variant="outline">
      <ToneDot className="size-1.5" tone={tone} />
      {compact ? (
        <>
          <span aria-hidden="true" className="nums">
            {short}
          </span>
          <span className="sr-only">{full}</span>
        </>
      ) : (
        <span className="nums">{full}</span>
      )}
    </Badge>
  );
}

/**
 * "Active job" and "Open lead" markers: a hairline chip with a status dot —
 * blue for work under way, the brand dot for an opportunity still in play.
 */
export function WorkBadges({ activeJobs, openLeads, compact = false, className }: WorkBadgesProps): ReactElement | null {
  if (activeJobs === 0 && openLeads === 0) return null;
  return (
    <span className={cn("flex flex-wrap items-center gap-1", className)}>
      {activeJobs > 0 && <WorkBadge adjective="active" compact={compact} count={activeJobs} noun="job" tone="info" />}
      {openLeads > 0 && <WorkBadge adjective="open" compact={compact} count={openLeads} noun="lead" tone="brand" />}
    </span>
  );
}

/* ── GoHighLevel sync marker ───────────────────────────────────────────── */

export const CONTACT_SYNC_LABEL: Record<ContactSync, string> = {
  synced: "In sync with GoHighLevel",
  syncing: "Syncing to GoHighLevel…",
  attention: "Needs review in the GoHighLevel sync log",
  queued: "Change queued until GoHighLevel reconnects",
  paused: "Sync paused while GoHighLevel is disconnected",
  unsynced: "Syncs once GoHighLevel is connected",
};

/** While the workspace is suspended, sync is paused on purpose: say so, not that GoHighLevel is down. */
const SUSPENDED_SYNC_LABEL: Partial<Record<ContactSync, string>> = {
  queued: "Change queued until the workspace is reactivated",
  paused: "Sync paused while the workspace is suspended",
};

function useContactSyncLabel(state: ContactSync): string {
  const suspended = useCurrentCompany().status === "suspended";
  return (suspended ? SUSPENDED_SYNC_LABEL[state] : undefined) ?? CONTACT_SYNC_LABEL[state];
}

function SyncGlyph({ state }: { state: ContactSync }): ReactElement {
  switch (state) {
    case "syncing":
      return <RefreshCwIcon aria-hidden="true" className="size-3.5 text-info motion-safe:animate-spin" />;
    case "queued":
      return <ClockIcon aria-hidden="true" className="size-3.5 text-muted-foreground" />;
    case "paused":
    case "unsynced":
      return <span aria-hidden="true" className="size-2 rounded-full border-[1.5px] border-muted-foreground/48" />;
    case "attention":
      return <ToneDot tone="warning" />;
    case "synced":
      return <ToneDot tone="success" />;
  }
}

/** The glyph and its words on one line, for a profile header where there is room to say it. */
export function ContactSyncLine({ state, className }: { state: ContactSync; className?: string }): ReactElement {
  const label = useContactSyncLabel(state);
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-muted-foreground text-xs", className)}>
      <span aria-hidden="true" className="inline-flex size-3.5 items-center justify-center">
        <SyncGlyph state={state} />
      </span>
      {label}
    </span>
  );
}

/** One contact's place in the two-way sync, as a dot (or a spinner while a push is in flight) with a tooltip. */
export function ContactSyncMarker({ state, className }: { state: ContactSync; className?: string }): ReactElement {
  const label = useContactSyncLabel(state);
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            aria-label={label}
            className={cn("inline-flex size-5 items-center justify-center align-middle", className)}
            role="img"
          />
        }
      >
        <SyncGlyph state={state} />
      </TooltipTrigger>
      <TooltipPopup>{label}</TooltipPopup>
    </Tooltip>
  );
}

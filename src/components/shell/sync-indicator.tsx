/**
 * The GoHighLevel heartbeat in the workspace top bar.
 *
 *   <SyncIndicator className? />  A compact status pill (dot + "GHL" + short state text on desktop)
 *                                  that opens a popover with the connection summary, recent sync
 *                                  events and "Sync now". Workspace only.
 */
import { type ReactElement, useLayoutEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "@/components/ui/popover";
import { relativeTime } from "@/lib/format";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { type SyncStatusSummary, useSyncStatus } from "@/store";
import { useHold, useNow } from "./sync-clock";
import { SyncPanel } from "./sync-panel";

type SyncState = SyncStatusSummary["state"];

/** How long "Syncing…" stays up at least, so a 400 ms push still reads as one (the sync toast follows it). */
const MIN_SYNCING_MS = notify.SYNCING_MS;

const DOT: Record<SyncState, string> = {
  synced: "bg-success",
  syncing: "bg-brand",
  attention: "bg-warning",
  disconnected: "bg-destructive",
  pending: "bg-muted-foreground/48",
};

/** While syncing, a ring pulses out of the dot (`pulse-halo`: transform and opacity, on the compositor). */
const HALO =
  "before:pointer-events-none before:absolute before:inset-0 before:rounded-full before:bg-brand before:opacity-0 motion-safe:before:animate-pulse-halo";

/**
 * The new colour fades in over the old one (the colour change as opacity: no repaint per frame). 320 ms, as
 * the label's fade and the other fades that start with a sync (the toast's pulse, a dropped card's column):
 * an animation costs the main thread a few frames where it starts and where it ends, and fades that start
 * and end together share them.
 */
const CROSSFADE = "[animation:fade-in_320ms_cubic-bezier(0.4,0,0.2,1)_both] motion-reduce:animate-none";
const LABEL_FADE = "[animation:fade-in_320ms_var(--ease-out-quint)_both] motion-reduce:animate-none";

/** The status dot. Its colour changes with the state; while syncing it pulses. */
function StatusDot({ tone, pulsing }: { tone: string; pulsing: boolean }): ReactElement {
  // The colour shown before the last change stays underneath while the new one fades in.
  const [colours, setColours] = useState({ now: tone, before: tone });
  if (colours.now !== tone) setColours({ now: tone, before: colours.now });
  return (
    <span aria-hidden="true" className={cn("relative size-2 shrink-0 rounded-full", colours.before, pulsing && HALO)}>
      <span
        className={cn("absolute inset-0 rounded-full", colours.now, colours.now !== colours.before && CROSSFADE)}
        key={colours.now}
      />
    </span>
  );
}

function label(state: SyncState, status: SyncStatusSummary): string {
  switch (state) {
    case "syncing":
      return "Syncing…";
    case "attention":
      return status.issues === 1 ? "1 needs review" : `${status.issues} need review`;
    case "disconnected":
      // A suspended account pauses sync, whatever the token's health.
      return status.paused ? "Paused" : "Disconnected";
    case "pending":
      return "Not connected";
    case "synced": {
      if (!status.lastSyncAt) return "Synced";
      const age = relativeTime(status.lastSyncAt);
      return `Synced ${age === "Yesterday" ? "yesterday" : age}`;
    }
  }
}

export function SyncIndicator({ className }: { className?: string }): ReactElement {
  const status = useSyncStatus();
  const [open, setOpen] = useState(false);
  useNow(30_000);
  const connected = status.state !== "disconnected" && status.state !== "pending";
  const syncing = useHold(status.state === "syncing", MIN_SYNCING_MS) && connected;
  const state: SyncState = syncing ? "syncing" : status.state;
  const text = label(state, status);
  // "Syncing…" goes: a sync toast whose push has settled says "Synced" in this same commit (one frame, one fade).
  useLayoutEffect(() => {
    if (!syncing) notify.syncShownDone();
  }, [syncing]);

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger
        render={
          <Button
            aria-label={`GoHighLevel sync: ${text}`}
            className={cn("gap-2 px-2.5 font-normal", className)}
            data-state={state}
            variant="outline"
          />
        }
      >
        <StatusDot
          pulsing={state === "syncing"}
          // Paused on purpose (a suspended account) is not an outage: a quiet dot, not a red one.
          tone={status.paused && state === "disconnected" ? DOT.pending : DOT[state]}
        />
        <span className="font-semibold text-[13px] tracking-tight">GHL</span>
        <span className={cn("min-w-[5.75rem] text-start text-muted-foreground text-xs nums max-md:hidden", LABEL_FADE)} key={text}>
          {text}
        </span>
      </PopoverTrigger>
      <PopoverPopup
        align="end"
        aria-label="GoHighLevel sync"
        className="w-[min(25rem,calc(100vw-1rem))]"
        sideOffset={6}
      >
        <SyncPanel onNavigate={() => setOpen(false)} status={status} />
      </PopoverPopup>
    </Popover>
  );
}

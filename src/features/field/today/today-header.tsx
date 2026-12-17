import { format } from "date-fns";
import { ChevronDownIcon } from "lucide-react";
import type { ReactElement } from "react";
import { ToneDot } from "@/components/shared/status-badge";
import { FieldMenuPopup, FieldPopoverPopup, useFieldActions } from "@/components/shell/field-screen";
import { Menu, MenuGroup, MenuGroupLabel, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "@/components/ui/menu";
import { Popover, PopoverDescription, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { MEMBER_STATUS, type StatusMeta } from "@/data/labels";
import type { MyDay } from "@/features/field/lib/use-my-stops";
import { firstName, plural, relativeTime, time } from "@/lib/format";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { type SyncStatusSummary, useSyncStatus } from "@/store";
import type { MemberStatus } from "@/types";

const PRESS =
  "outline-none transition-[background-color,scale] duration-150 ease-(--ease-out-quint) focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97]";

/* ── availability ──────────────────────────────────────────────────────── */

const AVAILABILITY: MemberStatus[] = ["available", "en_route", "on_job", "off_duty"];

/** The technician's own status as a pill; dispatch sees it on the board. */
function AvailabilityMenu({ status, memberId }: { status: MemberStatus; memberId: string }): ReactElement {
  const actions = useFieldActions();
  const meta = MEMBER_STATUS[status];

  return (
    <Menu>
      <MenuTrigger
        aria-label={`Your status: ${meta.label}. Change status`}
        className={cn(
          "relative inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-full border bg-card ps-3 pe-2.5 font-medium text-sm shadow-xs/5 hover:bg-accent/50 data-popup-open:bg-accent after:absolute after:inset-x-0 after:-inset-y-1",
          PRESS,
        )}
      >
        <ToneDot tone={meta.tone} />
        {meta.label}
        <ChevronDownIcon aria-hidden="true" className="size-4 text-muted-foreground" />
      </MenuTrigger>
      <FieldMenuPopup align="end" className="min-w-52">
        <MenuGroup>
          <MenuGroupLabel className="text-[13px]">Your status</MenuGroupLabel>
          <MenuRadioGroup
            onValueChange={(next: MemberStatus) => {
              if (next === status) return;
              actions.updateMember(memberId, { status: next });
              notify.success(`You're ${MEMBER_STATUS[next].label.toLowerCase()}`, "Dispatch sees it on the board.");
            }}
            value={status}
          >
            {AVAILABILITY.map((option) => (
              <MenuRadioItem className="min-h-11 text-[15px] sm:min-h-11 sm:text-[15px]" key={option} value={option}>
                <span className="flex items-center gap-2.5">
                  <ToneDot tone={MEMBER_STATUS[option].tone} />
                  {MEMBER_STATUS[option].label}
                </span>
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </MenuGroup>
      </FieldMenuPopup>
    </Menu>
  );
}

/* ── GoHighLevel sync ──────────────────────────────────────────────────── */

const SYNC_STATE: Record<SyncStatusSummary["state"], StatusMeta> = {
  syncing: { label: "Syncing", tone: "info" },
  synced: { label: "Synced", tone: "success" },
  attention: { label: "Needs attention", tone: "warning" },
  disconnected: { label: "Saved, sync queued", tone: "error" },
  pending: { label: "Not connected", tone: "neutral" },
};

/** A suspended workspace pauses sync on purpose: a quiet dot like the office pill's, not an outage. */
const PAUSED: StatusMeta = { label: "Paused", tone: "neutral" };

function syncDetail(sync: SyncStatusSummary): string {
  if (sync.paused) {
    return "Sync is paused while the workspace is suspended. Keep working — your changes are saved and queue until it's reactivated.";
  }
  if (sync.state === "disconnected") return "GoHighLevel is offline. Your changes are saved and queue until it's back.";
  if (sync.state === "pending") return "The office hasn't connected GoHighLevel yet. Your changes are saved here.";
  if (sync.state === "attention") return "The office is sorting out a sync issue. Your changes are saved.";
  return "Stops, notes, photos and leads you add here reach the office CRM within seconds.";
}

/** A tiny GHL status dot; tap it for the details. */
function SyncDot(): ReactElement {
  const sync = useSyncStatus();
  const meta = sync.paused ? PAUSED : SYNC_STATE[sync.state];

  return (
    <Popover>
      <PopoverTrigger
        aria-label={`GoHighLevel: ${meta.label}`}
        className={cn(
          "relative -my-2 inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2 font-medium text-[13px] text-muted-foreground hover:bg-accent/60 data-popup-open:bg-accent",
          PRESS,
        )}
      >
        <span className="relative inline-flex">
          {sync.state === "syncing" && (
            <span aria-hidden="true" className="absolute inset-0 rounded-full bg-info/60 motion-safe:animate-ping" />
          )}
          <ToneDot tone={meta.tone} />
        </span>
        GHL
      </PopoverTrigger>
      <FieldPopoverPopup align="start" className="w-72">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <ToneDot tone={meta.tone} />
            <PopoverTitle className="font-semibold text-sm">GoHighLevel · {meta.label}</PopoverTitle>
          </div>
          <PopoverDescription className="text-pretty text-[13px] text-muted-foreground leading-5">
            {syncDetail(sync)}
          </PopoverDescription>
          {sync.lastSyncAt && (sync.state === "synced" || sync.state === "syncing") && (
            <p className="nums text-[13px] text-muted-foreground">Last synced {relativeTime(sync.lastSyncAt)}</p>
          )}
        </div>
      </FieldPopoverPopup>
    </Popover>
  );
}

/* ── header ────────────────────────────────────────────────────────────── */

function greeting(now: Date): string {
  const hour = now.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function dayLine({ stops, summary }: MyDay): string {
  if (summary.total === 0) return "A clear schedule today";
  const count = plural(summary.total, "stop");
  if (summary.remaining === 0) return `${count} today · all done`;
  const first = stops.find((stop) => stop.status !== "cancelled");
  if (summary.done === 0 && first && first.status !== "in_progress" && first.status !== "en_route") {
    return `${count} today · first at ${time(first.start)}`;
  }
  return `${count} today · ${summary.remaining} to go`;
}

/**
 * The top of Today: date, the GHL dot, the technician's status, and a
 * greeting with the shape of the day.
 */
export function TodayHeader({ day, now }: { day: MyDay; now: number }): ReactElement {
  const date = new Date(now);
  return (
    <header className="flex flex-col gap-1 px-4 pt-3 pb-1">
      <div className="flex min-h-11 items-center gap-1">
        <p className="min-w-0 truncate font-medium text-[13px] text-muted-foreground">{format(date, "EEEE, MMMM d")}</p>
        <SyncDot />
        <div className="ms-auto">
          <AvailabilityMenu memberId={day.member.id} status={day.member.status} />
        </div>
      </div>
      <h1 className="text-balance font-semibold text-[1.75rem] leading-8 tracking-tight">
        {greeting(date)}, {firstName(day.member.name)}
      </h1>
      <p className="nums text-[15px] text-muted-foreground leading-6">{dayLine(day)}</p>
    </header>
  );
}

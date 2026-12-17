import { type KeyboardEvent, memo, type ReactElement, useMemo } from "react";
import { BOARD_CARD } from "@/components/shared/board-styles";
import { ModuleBadge } from "@/components/shared/module-badge";
import { PersonAvatar } from "@/components/shared/person";
import { LEAD_SOURCE } from "@/data/labels";
import { STAGE_BY_ID } from "@/data/pipeline";
import { money, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Lead, TeamMember } from "@/types";
import { CalculatorMarker, ClosedLine, HighPriorityMarker, NextActionChip } from "../lead-parts";
import { type FlashTone, useLeadFlash } from "../lib/flash";
import { daysInStage, isOpenStage, isStale, nextActionView } from "../lib/selectors";
import { usePipelineCommands } from "../pipeline-commands";
import { useCardGrab } from "./card-grab";
import { droppedRecently } from "./drop-guard";
import { LeadCardMenu } from "./lead-card-menu";

export interface LeadCardData {
  lead: Lead;
  customerName: string;
  owner: TeamMember | undefined;
  /** Show the industry badge — only when the company runs more than one module. */
  showModule: boolean;
  /** Clock for due dates and days in stage. */
  now: number;
}

/** The card surface, shared by the board card and its drag overlay. */
const CARD_SURFACE = cn(BOARD_CARD, "flex flex-col gap-2");

/** Everything inside the card. Pure: re-renders only when its lead, owner or the clock change. */
export const LeadCardBody = memo(function LeadCardBody({
  lead,
  customerName,
  owner,
  showModule,
  now,
}: LeadCardData): ReactElement {
  const next = nextActionView(lead, now);
  const open = isOpenStage(lead.stage);
  const days = daysInStage(lead, now);
  const stale = isStale(lead, now);
  const stageName = STAGE_BY_ID[lead.stage].name;

  return (
    <>
      <span className="flex min-w-0 items-start gap-2.5">
        <PersonAvatar name={customerName} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1 pe-6 font-semibold text-[13px] leading-5">
            <span className="truncate">{customerName}</span>
            {lead.priority === "high" && open && <HighPriorityMarker />}
          </span>
          <span className="flex items-end gap-1 pe-2">
            <span className="line-clamp-2 text-muted-foreground text-xs" title={lead.title}>{lead.title}</span>
            {showModule && <ModuleBadge className="shrink-0" moduleId={lead.moduleId} size="sm" />}
          </span>
        </span>
      </span>
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="nums shrink-0 font-semibold text-[15px] tracking-tight">{money(lead.value)}</span>
        <span className="ms-auto flex min-w-0 items-center gap-1">
          {lead.source === "calculator" && <CalculatorMarker />}
          <span className="truncate text-muted-foreground text-xs" title={LEAD_SOURCE[lead.source]}>
            {LEAD_SOURCE[lead.source]}
          </span>
        </span>
        {open && (
          <span
            className={cn("nums shrink-0 text-xs", stale ? "font-medium text-warning-foreground" : "text-muted-foreground")}
            title={plural(days, "day") + " in " + stageName + (stale ? " — going stale" : "")}
          >
            {days}d<span className="sr-only"> in {stageName}</span>
          </span>
        )}
      </span>
      <span className="flex min-w-0 items-center justify-between gap-2 border-t pt-2">
        {next ? (
          <NextActionChip className={cn("px-0 py-0.5", next.tone !== "overdue" && "bg-transparent")} view={next} />
        ) : <ClosedLine lead={lead} />}
        {owner && <PersonAvatar hue={owner.hue} initials={owner.initials} name={owner.name} size="xs" />}
      </span>
    </>
  );
});

/* ── flash ────────────────────────────────────────────────────────────── */

/**
 * A 2px border (not a ring: the pulse animates box-shadow) over a soft tint; `currentColor` drives the
 * expanding glow of `pulse-ring`. Each fades out before its flash ends.
 */
const FLASH_RING: Record<FlashTone, string> = {
  won: "border-2 border-success/64 bg-success/8 text-success dark:bg-success/14 [animation:pulse-ring_0.9s_var(--ease-out-quint)_2,fade-in_0.45s_ease-in_1.35s_reverse_both]",
  created:
    "border-2 border-brand/56 bg-brand/6 text-brand dark:bg-brand/12 [animation:pulse-ring_0.9s_var(--ease-out-quint)_2,fade-in_0.45s_ease-in_1.75s_reverse_both]",
  returned: "border-2 border-ring/48 [animation:fade-in_0.5s_ease-in_0.4s_reverse_both]",
};

function FlashRing({ tone }: { tone: FlashTone }): ReactElement {
  return (
    <span
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 rounded-xl motion-reduce:animate-none", FLASH_RING[tone])}
      data-flash={tone}
    />
  );
}

/* ── draggable card ───────────────────────────────────────────────────── */

function accessibleName({ lead, customerName, now }: Pick<LeadCardData, "lead" | "customerName" | "now">): string {
  const next = nextActionView(lead, now);
  const parts = [`${customerName}: ${lead.title}`, money(lead.value), STAGE_BY_ID[lead.stage].name];
  if (lead.priority === "high") parts.push("high priority");
  if (next) parts.push(`next: ${next.label}, ${next.due}`);
  return parts.join(". ");
}

/*
 * Built once (no class merging per render). The hover shadow is a layer over the card's own that fades in
 * (opacity, on the compositor): a box-shadow transition repaints the board's layers for every frame of it —
 * and a dropped card lands right under the pointer.
 */
const CARD_INTERACTIVE = cn(
  CARD_SURFACE,
  "cursor-grab hover:border-input touch-manipulation select-none outline-none [-webkit-touch-callout:none]",
  "transition-[box-shadow,border-color,background-color] duration-150 ease-(--ease-out-quint)",
  "after:pointer-events-none after:absolute after:-inset-px after:rounded-[inherit] after:opacity-0 after:shadow-md/5 after:transition-opacity after:duration-150 after:ease-(--ease-out-quint) hover:after:opacity-100 active:after:opacity-0",
  "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background",
);
const MENU_SLOT =
  "absolute end-1.5 top-1.5";

/**
 * A lead on the board: click or Enter opens it, Space / a mouse drag / a long
 * press picks it up. While it is in the air the card keeps its place unseen
 * (the drag engine hides it) and a dashed slot shows where it will land. It
 * reads nothing from dnd-kit, so a drag re-renders no card.
 */
export const DraggableLeadCard = memo(function DraggableLeadCard(props: LeadCardData): ReactElement {
  const { lead, customerName, now } = props;
  const commands = usePipelineCommands();
  const board = useCardGrab();
  const flash = useLeadFlash(lead.id);
  const label = useMemo(() => accessibleName({ lead, customerName, now }), [lead, customerName, now]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    board.grab(event, lead.id, "onKeyDown");
    if (event.key === "Enter" && !event.defaultPrevented && !board.dragging()) {
      event.preventDefault();
      commands.openLead(lead.id);
    }
  };

  return (
    <div className="group/card relative" data-lead-card={lead.id} data-testid="lead-card" role="listitem">
      <div
        aria-describedby={board.describedBy}
        aria-label={label}
        aria-roledescription="draggable lead"
        className={CARD_INTERACTIVE}
        data-card-activator
        onClick={() => {
          if (!droppedRecently()) commands.openLead(lead.id);
        }}
        onKeyDown={onKeyDown}
        onPointerDown={(event) => board.grab(event, lead.id, "onPointerDown")}
        onTouchStart={(event) => board.grab(event, lead.id, "onTouchStart")}
        role="button"
        tabIndex={0}
      >
        <LeadCardBody {...props} />
      </div>
      <LeadCardMenu className={MENU_SLOT} customerName={customerName} lead={lead} />
      {flash && <FlashRing key={flash.key} tone={flash.tone} />}
    </div>
  );
});

/**
 * Lifted: a slight tilt and a soft large shadow that ease in on pick-up (`starting:`) and settle while
 * the drop animation runs (`.is-dropping` on the overlay). Only rotate, scale and opacity animate (the big
 * shadow is a layer that fades), so the compositor plays both without repainting the card every frame.
 * Settling outlasts the overlay's flight (240 ms): the ease-out has done its visible work by the landing,
 * and the overlay leaves with its transitions still running — their end is not one more frame to draw.
 */
const CARD_LIFTED = cn(
  CARD_SURFACE,
  "cursor-grabbing select-none border-input",
  "rotate-[1.5deg] scale-[1.03] transition-[rotate,scale] duration-200 ease-(--ease-out-quint)",
  "starting:rotate-0 starting:scale-100 in-[.is-dropping]:rotate-0 in-[.is-dropping]:scale-100 in-[.is-dropping]:duration-320",
  "motion-reduce:rotate-0 motion-reduce:scale-100 motion-reduce:transition-none",
);
const LIFT_SHADOW = cn(
  "pointer-events-none absolute -inset-px rounded-[inherit]",
  "shadow-[0_18px_36px_-12px_--theme(--color-black/24%),0_6px_14px_-6px_--theme(--color-black/12%)] dark:shadow-[0_18px_36px_-12px_--theme(--color-black/64%),0_6px_14px_-6px_--theme(--color-black/40%)]",
  "transition-opacity duration-200 ease-(--ease-out-quint) starting:opacity-0 in-[.is-dropping]:opacity-0 in-[.is-dropping]:duration-320 motion-reduce:transition-none",
);

/** The copy that follows the pointer, with the grabbing hand. */
export const LeadCardOverlay = memo(function LeadCardOverlay(props: LeadCardData): ReactElement {
  return (
    <div className={CARD_LIFTED} data-testid="lead-card-overlay">
      <span aria-hidden="true" className={LIFT_SHADOW} />
      <LeadCardBody {...props} />
    </div>
  );
});

import { useDraggable } from "@dnd-kit/core";
import { CheckIcon, TriangleAlertIcon } from "lucide-react";
import { type CSSProperties, memo, type ReactElement } from "react";
import { AvatarStack, type PersonLike } from "@/components/shared/person";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { APPOINTMENT_STATUS, APPOINTMENT_TYPE } from "@/data/labels";
import { MODULE_BY_ID } from "@/data/modules";
import { APPOINTMENT_KIND_ICON } from "@/features/field/lib/appointment-kind";
import { cn } from "@/lib/utils";
import type { Appointment } from "@/types";
import { sameFace } from "./block-face";
import { isDropped, isLocked } from "./selectors";
import { clockLabel, PX_PER_MINUTE, rangeLabel } from "./time";

/** What a block needs to draw itself, resolved once by the board. */
export interface BlockFace {
  appointment: Appointment;
  /** Minutes past midnight. */
  start: number;
  end: number;
  customer: string;
  city: string;
  crew: PersonLike[];
  /** Other active appointments of the same person in this window. */
  conflicts: Appointment[];
}

/** Gap between a block and the row lines around it. */
const INSET = 1;

type Density = "line" | "compact" | "full" | "roomy";

function densityFor(height: number): Density {
  if (height < 34) return "line";
  if (height < 54) return "compact";
  if (height < 120) return "full";
  return "roomy";
}

function conflictText(conflicts: readonly Appointment[]): string {
  const first = conflicts[0];
  if (!first) return "";
  const more = conflicts.length > 1 ? ` and ${conflicts.length - 1} more` : "";
  return `Overlaps ${first.title}${more}`;
}

/** The visible part of a block: shared by the board and the drag overlay. */
function BlockBody({
  face,
  height,
  narrow = false,
  timeLabel,
  note,
  stickyLabel = true,
}: {
  face: BlockFace;
  height: number;
  /** Sharing the column's width with an overlapping block: start time only, title over two lines. */
  narrow?: boolean;
  /** Replaces the time range, e.g. the new range while dragging. */
  timeLabel?: string;
  /** A warning line under the title, e.g. what a drop would overlap. */
  note?: string;
  /** Keep a tall block's label under the board's header while scrolling (not in the drag overlay). */
  stickyLabel?: boolean;
}): ReactElement {
  const { appointment } = face;
  const density = densityFor(height);
  const Icon = APPOINTMENT_KIND_ICON[appointment.type];
  const done = appointment.status === "completed";
  const dropped = isDropped(appointment);
  const conflict = face.conflicts.length > 0;
  const time =
    timeLabel ?? (density === "line" || narrow ? clockLabel(face.start) : rangeLabel(face.start, face.end));
  const status = APPOINTMENT_STATUS[appointment.status];

  const marker = done ? (
    <CheckIcon aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" strokeWidth={2.75} />
  ) : (
    <Icon aria-hidden="true" className="size-3 shrink-0 text-muted-foreground/80" />
  );

  // Hover detail for the pointer; screen readers get the same words from the sr-only line below.
  const warning = conflict && (
    <Tooltip>
      <TooltipTrigger render={<span className="inline-flex shrink-0 text-warning-foreground" />}>
        <TriangleAlertIcon aria-hidden="true" className="size-3" />
      </TooltipTrigger>
      <TooltipPopup>{conflictText(face.conflicts)}</TooltipPopup>
    </Tooltip>
  );

  const title = (
    <span
      className={cn(
        "min-w-0 font-medium text-[13px] text-foreground leading-4",
        // Two lines once there is room for them and the customer underneath (or in a narrow lane, instead of it).
        height >= 76 || (narrow && density !== "compact") ? "line-clamp-2 break-words" : "truncate",
        (done || dropped) && "text-muted-foreground",
        dropped && "line-through decoration-muted-foreground/60",
      )}
    >
      {appointment.title}
    </span>
  );

  return (
    <>
      {/* The industry, as a left accent. */}
      <span
        aria-hidden="true"
        className={cn(
          "absolute inset-y-0 start-0 w-[3px]",
          MODULE_BY_ID[appointment.moduleId].tone.solid,
          (done || dropped) && "opacity-40",
        )}
      />
      <span className="sr-only">
        {`${APPOINTMENT_TYPE[appointment.type].label}, ${status.label}. `}
        {conflict ? `${conflictText(face.conflicts)}. ` : ""}
      </span>
      {density === "line" ? (
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="nums shrink-0 text-[11px] text-muted-foreground leading-4">{time}</span>
          {title}
          <span className="ms-auto flex shrink-0 items-center gap-1">
            {warning}
            {marker}
          </span>
        </span>
      ) : (
        <>
          {/* A long job keeps its label in view while the board scrolls past its top. */}
          <span className={cn("flex min-w-0 flex-col gap-0.5", stickyLabel && density === "roomy" && "sticky top-[calc(var(--board-header,0px)+0.25rem)]")}>
            <span className="flex min-w-0 items-center gap-1">
              {appointment.status === "en_route" && (
                <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-warning" />
              )}
              <span
                className={cn(
                  "nums truncate text-[11px] text-muted-foreground leading-4",
                  timeLabel !== undefined && "font-medium text-brand",
                )}
              >
                {dropped ? `${status.label} · ${time}` : time}
              </span>
              <span className="ms-auto flex shrink-0 items-center gap-1">
                {warning}
                {marker}
              </span>
            </span>
            {title}
            {note ? (
              <span className="flex min-w-0 items-center gap-1 text-[11px] text-warning-foreground leading-4">
                <TriangleAlertIcon aria-hidden="true" className="size-3 shrink-0" />
                <span className="truncate">{note}</span>
              </span>
            ) : (
              density !== "compact" &&
              !(narrow && height < 76) && (
                <span className="truncate text-[11px] text-muted-foreground leading-4">
                  {face.customer}
                  {density === "roomy" && face.city ? ` · ${face.city}` : ""}
                </span>
              )
            )}
          </span>
          {density === "roomy" && face.crew.length > 1 && (
            <AvatarStack className="mt-auto" max={4} people={face.crew} size="xs" />
          )}
        </>
      )}
    </>
  );
}

/**
 * The board's copy of a block body. Every block re-renders when dnd-kit's context moves (a drag starting,
 * crossing a column or ending) and the board rebuilds its faces after any change to the day; the body —
 * icons, tooltip, avatars — only re-renders when what it shows changed.
 */
const BoardBlockBody = memo(
  BlockBody,
  (previous, next) =>
    previous.height === next.height &&
    previous.narrow === next.narrow &&
    previous.timeLabel === next.timeLabel &&
    previous.note === next.note &&
    previous.stickyLabel === next.stickyLabel &&
    sameFace(previous.face, next.face),
);

/** Surface + border for each status: quiet, except what is live or clashing. */
function surface(appointment: Appointment, conflict: boolean): string {
  if (isDropped(appointment)) return "border-dashed bg-transparent text-muted-foreground";
  // Done: a quiet card (muted ink, faded accent, a check) that still reads against the dimmed past.
  if (appointment.status === "completed") return "bg-card/85 shadow-none";
  if (conflict) return "border-warning/50 bg-[color-mix(in_oklab,var(--warning)_7%,var(--card))]";
  if (appointment.status === "in_progress") return "border-brand/50 bg-card ring-1 ring-brand/50";
  return "bg-card";
}

const BLOCK =
  "group/block absolute z-[1] flex flex-col items-stretch gap-0.5 overflow-clip rounded-lg border py-1 ps-2.5 pe-1.5 text-start shadow-xs/5 outline-none transition-[box-shadow,opacity,background-color] duration-150 ease-(--ease-out-quint) focus-visible:ring-2 focus-visible:ring-ring";

export interface AppointmentBlockProps {
  face: BlockFace;
  /** The column this copy of the block sits in (a crew appointment is in every assignee's column). */
  memberId: string;
  lane: number;
  lanes: number;
  /** Minutes past midnight of the axis top. */
  axisStart: number;
  /** Briefly ringed after it was booked. */
  highlighted: boolean;
  /** Another copy of this block is being dragged. */
  dimmed: boolean;
  onOpen: (appointmentId: string) => void;
}

/** One appointment on the day board, absolutely positioned by time and lane; drag it to reschedule or reassign. */
export const AppointmentBlock = memo(function AppointmentBlock({
  face,
  memberId,
  lane,
  lanes,
  axisStart,
  highlighted,
  dimmed,
  onOpen,
}: AppointmentBlockProps): ReactElement {
  const { appointment } = face;
  const locked = isLocked(appointment);
  const { listeners, setNodeRef, isDragging } = useDraggable({
    id: `${appointment.id}::${memberId}`,
    data: { appointmentId: appointment.id, memberId },
    disabled: locked,
  });
  const height = (face.end - face.start) * PX_PER_MINUTE - INSET * 2;
  const style: CSSProperties = {
    top: (face.start - axisStart) * PX_PER_MINUTE + INSET,
    height,
    left: `calc(${(lane / lanes) * 100}% + 2px)`,
    width: `calc(${100 / lanes}% - 4px)`,
  };

  return (
    <button
      {...listeners}
      className={cn(
        BLOCK,
        surface(appointment, face.conflicts.length > 0),
        !locked && "cursor-grab touch-manipulation hover:shadow-sm/8 active:cursor-grabbing",
        locked && "cursor-pointer hover:bg-muted",
        (isDragging || dimmed) && "opacity-40",
        highlighted && "ring-2 ring-brand",
      )}
      data-appointment-id={appointment.id}
      data-testid="schedule-block"
      onClick={() => onOpen(appointment.id)}
      ref={setNodeRef}
      style={style}
      type="button"
    >
      <BoardBlockBody face={face} height={height} narrow={lanes > 1} />
    </button>
  );
});

/**
 * The block under the pointer while dragging: the range it would land on, and
 * — since it covers the drop slot — what it would overlap there.
 */
export function AppointmentBlockOverlay({
  face,
  timeLabel,
  clash,
}: {
  face: BlockFace;
  timeLabel: string;
  /** Title of what the drop would overlap. */
  clash: string | undefined;
}): ReactElement {
  const height = (face.end - face.start) * PX_PER_MINUTE - INSET * 2;
  return (
    <div
      className={cn(
        BLOCK,
        "relative size-full cursor-grabbing shadow-lg/10",
        clash
          ? "border-warning/60 bg-[color-mix(in_oklab,var(--warning)_9%,var(--card))] ring-1 ring-warning/40"
          : "bg-card ring-1 ring-foreground/10",
      )}
    >
      <BlockBody
        face={{ ...face, conflicts: [] }}
        height={height}
        note={clash ? `Overlaps ${clash}` : undefined}
        stickyLabel={false}
        timeLabel={timeLabel}
      />
    </div>
  );
}

import { useDroppable } from "@dnd-kit/core";
import { TriangleAlertIcon } from "lucide-react";
import { memo, type ReactElement } from "react";
import { PersonAvatar } from "@/components/shared/person";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { TeamMember } from "@/types";
import { AppointmentBlock, type BlockFace } from "./appointment-block";
import { sameFace } from "./block-face";
import { hoursLabel, PX_PER_MINUTE, rangeLabel } from "./time";
import type { DragTarget } from "./use-board-drag";

export interface ColumnBlock {
  face: BlockFace;
  lane: number;
  lanes: number;
}

export interface BoardColumnData {
  member: TeamMember;
  blocks: ColumnBlock[];
  /** Active booked minutes that day. */
  booked: number;
  /** Blocks of this person that overlap another of theirs. */
  overlaps: number;
}

/** Shared by the header cells and the columns so they always line up. */
export const COLUMN_WIDTH = "min-w-44 flex-1 basis-0";

/* ── header ────────────────────────────────────────────────────────────── */

/** Name, presence and a small load meter: how much of the working day is booked. */
export const ColumnHeader = memo(function ColumnHeader({
  member,
  booked,
  overlaps,
  dayMinutes,
}: {
  member: TeamMember;
  booked: number;
  overlaps: number;
  /** Length of the business day, for the meter. */
  dayMinutes: number;
}): ReactElement {
  const load = dayMinutes > 0 ? booked / dayMinutes : 0;
  return (
    <div className={cn(COLUMN_WIDTH, "flex h-14 items-center gap-2.5 border-s px-3")} data-testid="schedule-column-header">
      <PersonAvatar hue={member.hue} initials={member.initials} name={member.name} size="sm" status={member.status} />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate font-medium text-[13px] leading-5">{member.name}</span>
          {overlaps > 0 && (
            <span
              className="ms-auto inline-flex shrink-0 items-center gap-0.5 rounded-md bg-warning/10 px-1 text-[11px] text-warning-foreground leading-4 dark:bg-warning/16"
              title={plural(overlaps, "overlapping appointment")}
            >
              <TriangleAlertIcon aria-hidden="true" className="size-3" />
              <span className="sr-only">{plural(overlaps, "overlapping appointment")}</span>
              <span aria-hidden="true" className="nums">
                {overlaps}
              </span>
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <span aria-hidden="true" className="h-1 w-8 shrink-0 overflow-hidden rounded-full bg-muted">
            <span
              className={cn("block h-full rounded-full", load > 1 ? "bg-warning" : "bg-foreground/45")}
              style={{ width: `${Math.min(1, load) * 100}%` }}
            />
          </span>
          <span className="nums truncate text-[11px] text-muted-foreground leading-4">
            {booked > 0 ? `${hoursLabel(booked)} booked` : "Free all day"}
          </span>
        </div>
      </div>
    </div>
  );
});

/* ── column ────────────────────────────────────────────────────────────── */

/** Where a drop would land: a dashed slot with the new time, amber when it overlaps. */
function DropGhost({ target, axisStart }: { target: DragTarget; axisStart: number }): ReactElement {
  const clash = target.clashes[0];
  const note = target.invalid
    ? "Already on this appointment"
    : clash
      ? `Overlaps ${clash.title}`
      : undefined;
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-x-0.5 z-[3] flex flex-col gap-0.5 rounded-lg border-2 border-dashed px-2 py-1",
        target.invalid
          ? "border-muted-foreground/40 bg-muted/60"
          : clash
            ? "border-warning/70 bg-warning/8 dark:bg-warning/16"
            : "border-brand/60 bg-brand/6 dark:bg-brand/12",
      )}
      data-testid="schedule-drop-ghost"
      style={{
        top: (target.start - axisStart) * PX_PER_MINUTE + 1,
        height: (target.end - target.start) * PX_PER_MINUTE - 2,
      }}
    >
      <span className={cn("nums font-medium text-[11px] leading-4", target.invalid ? "text-muted-foreground" : "text-foreground")}>
        {rangeLabel(target.start, target.end)}
      </span>
      {note && (
        <span
          className={cn(
            "flex min-w-0 items-center gap-1 text-[11px] leading-4",
            target.invalid ? "text-muted-foreground" : "text-warning-foreground",
          )}
        >
          {!target.invalid && <TriangleAlertIcon className="size-3 shrink-0" />}
          <span className="truncate">{note}</span>
        </span>
      )}
    </div>
  );
}

export interface BoardColumnProps {
  column: BoardColumnData;
  axisStart: number;
  /** The drop target, when it is this column. */
  target: DragTarget | undefined;
  /** The appointment being dragged, so its copies in other columns dim too. */
  draggingId: string | undefined;
  highlightId: string | undefined;
  onOpen: (appointmentId: string) => void;
  className?: string;
}

/** Two columns that draw the same: the same person, load and blocks (each in the same lane, drawing the same). */
function sameColumn(a: BoardColumnData, b: BoardColumnData): boolean {
  return (
    a === b ||
    (a.member === b.member &&
      a.booked === b.booked &&
      a.overlaps === b.overlaps &&
      a.blocks.length === b.blocks.length &&
      a.blocks.every((block, index) => {
        const other = b.blocks[index];
        return block.lane === other.lane && block.lanes === other.lanes && sameFace(block.face, other.face);
      }))
  );
}

/**
 * One person's day: a drop zone holding their blocks. The board rebuilds its columns after any change to the
 * day; a column that still draws the same skips its render (dnd-kit's own context still reaches it mid-drag).
 */
export const BoardColumn = memo(function BoardColumn({
  column,
  axisStart,
  target,
  draggingId,
  highlightId,
  onOpen,
  className,
}: BoardColumnProps): ReactElement {
  const { setNodeRef } = useDroppable({ id: column.member.id });
  return (
    <div
      className={cn(
        COLUMN_WIDTH,
        "relative border-s transition-colors duration-150",
        target && !target.invalid && "bg-accent/40",
        className,
      )}
      data-member-id={column.member.id}
      data-testid="schedule-column"
      ref={setNodeRef}
    >
      {column.blocks.map(({ face, lane, lanes }) => (
        <AppointmentBlock
          axisStart={axisStart}
          dimmed={draggingId === face.appointment.id}
          face={face}
          highlighted={highlightId === face.appointment.id}
          key={face.appointment.id}
          lane={lane}
          lanes={lanes}
          memberId={column.member.id}
          onOpen={onOpen}
        />
      ))}
      {target && <DropGhost axisStart={axisStart} target={target} />}
    </div>
  );
}, sameColumnProps);

function sameColumnProps(previous: BoardColumnProps, next: BoardColumnProps): boolean {
  return (
    previous.axisStart === next.axisStart &&
    previous.target === next.target &&
    previous.draggingId === next.draggingId &&
    previous.highlightId === next.highlightId &&
    previous.onOpen === next.onOpen &&
    previous.className === next.className &&
    sameColumn(previous.column, next.column)
  );
}

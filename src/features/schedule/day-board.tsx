import { DndContext, DragOverlay, MeasuringStrategy, pointerWithin, useDndContext } from "@dnd-kit/core";
import { isBefore, startOfDay } from "date-fns";
import { type CSSProperties, type ReactElement, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { useNow } from "@/components/shell/sync-clock";
import { afterPaint } from "@/features/pipeline/lib/after-paint";
import { cn } from "@/lib/utils";
import { useLookups } from "@/store";
import type { Appointment, TeamMember } from "@/types";
import { AppointmentBlockOverlay, type BlockFace } from "./appointment-block";
import { BoardColumn, type BoardColumnData, ColumnHeader } from "./board-column";
import { bookedMinutes, placeColumn } from "./selectors";
import { type BoardMove, moveChanges, useBoardDrag } from "./use-board-drag";
import {
  axisHeight,
  axisHours,
  clockLabel,
  hourLabel,
  minutesOfDay,
  PX_PER_MINUTE,
  rangeLabel,
  SLOT_HEIGHT,
  span,
  type TimeAxis,
  timeAxis,
} from "./time";

/** Width of the time gutter, in px (matches `w-14`). */
const GUTTER = 56;
/** Narrowest a column gets before the board scrolls sideways (matches `min-w-44` in COLUMN_WIDTH). */
const COLUMN_MIN = 176;
/** Room under the last row, so the final block never sits on the card's edge. */
const BOTTOM_PAD = 12;

/** Hour lines solid, half-hour lines fainter — drawn as backgrounds, not one element per row. */
const GRID_LINES: CSSProperties = {
  backgroundImage:
    "linear-gradient(to bottom, var(--border) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in oklab, var(--border) 45%, transparent) 1px, transparent 1px)",
  backgroundPosition: `0 0, 0 ${SLOT_HEIGHT}px`,
  backgroundSize: `100% ${SLOT_HEIGHT * 2}px, 100% ${SLOT_HEIGHT * 2}px`,
};

/**
 * Columns are measured when a drag starts and not again once it ends (dnd-kit's default; auto-scroll is
 * compensated from that measurement). "Always" re-measured every column inside the drop, forcing a layout of
 * the just-changed board — the drop's longest task.
 */
const MEASURING = { droppable: { strategy: MeasuringStrategy.WhileDragging } } as const;

/** Edge scrolling while a block is held near the board's edges (a constant: dnd-kit's options, like its sensors). */
const AUTO_SCROLL = { threshold: { x: 0.1, y: 0.12 } };

/**
 * The day's list with a dropped appointment where the save will put it (the store's `placeByStart`): in place when
 * its start is unchanged, else after every appointment that starts no later — so blocks sharing a slot keep their
 * lanes when the save lands a frame later.
 */
function withLanded(appointments: readonly Appointment[], landed: Appointment): readonly Appointment[] {
  const original = appointments.find((appointment) => appointment.id === landed.id);
  if (!original) return appointments;
  if (original.start === landed.start) {
    return appointments.map((appointment) => (appointment.id === landed.id ? landed : appointment));
  }
  const rest = appointments.filter((appointment) => appointment.id !== landed.id);
  const start = Date.parse(landed.start);
  const index = rest.findIndex((appointment) => Date.parse(appointment.start) > start);
  return index === -1 ? [...rest, landed] : [...rest.slice(0, index), landed, ...rest.slice(index)];
}

/**
 * dnd-kit calls neither onDragEnd nor onDragCancel when the pointer is released before its pick-up has rendered (a
 * quick flick on a busy phone); the board would keep the block dimmed. This clears the board's drag whenever dnd-kit
 * has none while the board still holds one.
 */
function DragIdleGuard({ dragging, onIdle }: { dragging: boolean; onIdle: () => void }): null {
  const { active } = useDndContext();
  const idle = dragging && active === null;
  useEffect(() => {
    if (idle) onIdle();
  }, [idle, onIdle]);
  return null;
}

/** Resolves each person's column: blocks with their faces, lanes and conflicts, and the load. */
function useBoardColumns(members: readonly TeamMember[], appointments: readonly Appointment[]): BoardColumnData[] {
  const lookups = useLookups();
  return useMemo(
    () =>
      members.map((member) => {
        const mine = appointments.filter((appointment) => appointment.assigneeIds.includes(member.id));
        const placed = placeColumn(mine);
        return {
          member,
          booked: bookedMinutes(mine),
          overlaps: placed.filter((item) => item.conflicts.length > 0).length,
          blocks: placed.map((item) => ({
            lane: item.lane,
            lanes: item.lanes,
            face: {
              appointment: item.appointment,
              start: item.start,
              end: item.end,
              customer: lookups.customer(item.appointment.customerId)?.name ?? "Customer",
              city: item.appointment.address.city,
              crew: item.appointment.assigneeIds.flatMap((id) => lookups.member(id) ?? []),
              conflicts: item.conflicts,
            },
          })),
        };
      }),
    [members, appointments, lookups],
  );
}

/** Minutes either side of "now" in which an hour label would sit under the now pill. */
const NOW_LABEL_CLEARANCE = 14;

function TimeGutter({ axis, nowMinute }: { axis: TimeAxis; nowMinute: number | undefined }): ReactElement {
  const hours = axisHours(axis).filter(
    (minutes) => nowMinute === undefined || Math.abs(minutes + 8 - nowMinute) > NOW_LABEL_CLEARANCE,
  );
  return (
    <div aria-hidden="true" className="sticky start-0 z-10 w-14 shrink-0 bg-card">
      {hours.map((minutes) => (
        <span
          className="nums absolute end-2.5 text-[11px] text-muted-foreground leading-none"
          key={minutes}
          style={{ top: (minutes - axis.start) * PX_PER_MINUTE + 5 }}
        >
          {hourLabel(minutes)}
        </span>
      ))}
      {nowMinute !== undefined && (
        <span
          className="nums absolute end-1.5 z-[1] -translate-y-1/2 rounded-md bg-brand px-1 py-0.5 font-semibold text-[10px] text-brand-foreground leading-none"
          style={{ top: (nowMinute - axis.start) * PX_PER_MINUTE }}
        >
          {clockLabel(nowMinute)}
        </span>
      )}
    </div>
  );
}

export interface DayBoardProps {
  day: Date;
  isToday: boolean;
  /** One column each, in this order. */
  members: readonly TeamMember[];
  /** The day's appointments (filtered). */
  appointments: readonly Appointment[];
  hours: { start: number; end: number };
  highlightId: string | undefined;
  onOpen: (appointmentId: string) => void;
  onMove: (move: BoardMove) => void;
  /** A team filter chose the columns (they stay whatever is booked), as `boardMembers` builds them. */
  memberFiltered?: boolean;
  /** The row of names and load meters (phones show one person, named by the switcher above). */
  showHeader?: boolean;
  className?: string;
}

/**
 * The dispatch board: a shared time axis down the side, one column per
 * person, appointments as blocks sized by duration. Scrolls inside its card
 * with a sticky header row and time gutter, opens on "now", and lets the
 * office drag a block to another time or person.
 */
export function DayBoard({
  day,
  isToday,
  members,
  appointments,
  hours,
  highlightId,
  onOpen,
  onMove,
  memberFiltered = false,
  showHeader = true,
  className,
}: DayBoardProps): ReactElement {
  // A drop lands like the pipeline's and the jobs board's: the block shows at its new time and place at once,
  // and its move is saved a painted frame later (store, sync, toast, the page and its rail re-rendering), so
  // the drop's own task only moves the block.
  const [landed, setLanded] = useState<Appointment | null>(null);
  const pending = useRef<{ move: BoardMove; cancel: () => void } | null>(null);
  const save = useRef(onMove);
  useLayoutEffect(() => {
    save.current = onMove;
  });

  /** Saves a landed drop now: a frame after it, before another pick-up, or as the board goes away (no render). */
  const commit = useCallback((render = true) => {
    const landing = pending.current;
    if (!landing) return;
    pending.current = null;
    landing.cancel();
    if (!render) {
      save.current(landing.move);
      return;
    }
    // One render: the store's new times and the end of the landed copy that showed them until now.
    flushSync(() => {
      save.current(landing.move);
      setLanded(null);
    });
  }, []);

  const land = useCallback(
    (move: BoardMove) => {
      commit();
      setLanded({ ...move.appointment, ...moveChanges(move) });
      pending.current = { move, cancel: afterPaint(() => commit()) };
    },
    [commit],
  );

  useEffect(() => () => commit(false), [commit]);

  const shown = useMemo(() => (landed ? withLanded(appointments, landed) : appointments), [appointments, landed]);
  // The save drops a column the move emptied when only that visit had put it there (a non-technician, with no team
  // filter — `boardMembers`' rule); it goes with the landing, so the board reflows once, at the drop.
  const columnMembers = useMemo(
    () =>
      landed && !memberFiltered
        ? members.filter(
            (member) =>
              member.role === "technician" || shown.some((appointment) => appointment.assigneeIds.includes(member.id)),
          )
        : members,
    [landed, memberFiltered, members, shown],
  );
  const columns = useBoardColumns(columnMembers, shown);
  const axis = useMemo(() => timeAxis(hours, shown), [hours, shown]);
  const now = useNow(30_000);
  const nowMinute = minutesOfDay(new Date(now));
  const showNow = isToday && nowMinute >= axis.start && nowMinute <= axis.end;
  const past = isToday
    ? Math.min(axis.end, Math.max(axis.start, nowMinute)) - axis.start
    : isBefore(day, startOfDay(new Date(now)))
      ? axis.end - axis.start
      : 0;

  const faces = useMemo(() => {
    const index = new Map<string, BlockFace>();
    for (const column of columns) {
      for (const block of column.blocks) index.set(`${block.face.appointment.id}::${column.member.id}`, block.face);
    }
    return index;
  }, [columns]);
  const faceOf = useCallback((appointmentId: string, memberId: string) => faces.get(`${appointmentId}::${memberId}`), [faces]);
  const appointmentsOf = useCallback(
    (memberId: string) =>
      columns.find((column) => column.member.id === memberId)?.blocks.map((block) => block.face.appointment) ?? [],
    [columns],
  );
  const nameOf = useCallback(
    (memberId: string) => columns.find((column) => column.member.id === memberId)?.member.name ?? "this person",
    [columns],
  );
  const drag = useBoardDrag({ faceOf, appointmentsOf, nameOf, axis, onMove: land, onPickUp: commit });
  const { justDropped } = drag;
  const open = useCallback(
    (appointmentId: string) => {
      if (!justDropped()) onOpen(appointmentId);
    },
    [justDropped, onOpen],
  );

  // Open on the present (today) or on the first booking, once per day shown — never while someone is scrolling.
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrolledFor = useRef<number | null>(null);
  const dayStamp = day.getTime();
  const firstStart = appointments.reduce((first, appointment) => Math.min(first, span(appointment).start), Number.POSITIVE_INFINITY);
  const focus = showNow ? nowMinute - 90 : Number.isFinite(firstStart) ? firstStart - 30 : axis.start;
  useLayoutEffect(() => {
    const viewport = scrollRef.current;
    if (!viewport || scrolledFor.current === dayStamp) return;
    scrolledFor.current = dayStamp;
    viewport.scrollTop = Math.max(0, (focus - axis.start) * PX_PER_MINUTE);
  }, [dayStamp, focus, axis.start]);

  const height = axisHeight(axis);
  const dayMinutes = (hours.end - hours.start) * 60;
  const target = drag.target;

  return (
    <DndContext
      accessibility={drag.accessibility}
      autoScroll={AUTO_SCROLL}
      collisionDetection={pointerWithin}
      measuring={MEASURING}
      onDragCancel={drag.onDragCancel}
      onDragEnd={drag.onDragEnd}
      onDragMove={drag.onDragMove}
      onDragStart={drag.onDragStart}
      sensors={drag.sensors}
    >
      <DragIdleGuard dragging={drag.source !== null} onIdle={drag.release} />
      <div
        aria-label="Day board"
        className={cn(
          "relative isolate min-h-0 flex-1 overflow-auto overscroll-contain",
          // Where a tall block's label sticks: under the header row, else at the top.
          showHeader ? "[--board-header:3.5625rem]" : "[--board-header:0px]",
          className,
        )}
        data-testid="schedule-board"
        ref={scrollRef}
        role="region"
      >
        <div className="flex flex-col" style={{ width: `max(100%, ${GUTTER + columns.length * COLUMN_MIN}px)` }}>
          {showHeader && (
            <div className="sticky top-0 z-20 flex border-b bg-card">
              <div className="sticky start-0 z-10 w-14 shrink-0 bg-card" />
              {columns.map((column) => (
                <ColumnHeader
                  booked={column.booked}
                  dayMinutes={dayMinutes}
                  key={column.member.id}
                  member={column.member}
                  overlaps={column.overlaps}
                />
              ))}
            </div>
          )}
          <div className="relative flex" style={{ height: height + BOTTOM_PAD }}>
            <TimeGutter axis={axis} nowMinute={showNow ? nowMinute : undefined} />
            <div className="relative flex flex-1" style={GRID_LINES}>
              {past > 0 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 z-0 bg-muted/45 dark:bg-muted/30"
                  style={{ height: past * PX_PER_MINUTE }}
                />
              )}
              {columns.map((column) => (
                <BoardColumn
                  axisStart={axis.start}
                  column={column}
                  draggingId={drag.source?.face.appointment.id}
                  highlightId={highlightId}
                  key={column.member.id}
                  onOpen={open}
                  target={target?.memberId === column.member.id ? target : undefined}
                />
              ))}
              {showNow && (
                // Under the blocks (they sit at z-1), so it never strikes through a label; the gutter pill tells the time.
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 z-0 h-0 border-brand border-t-[1.5px]"
                  data-testid="schedule-now-line"
                  style={{ top: (nowMinute - axis.start) * PX_PER_MINUTE }}
                >
                  <span className="absolute -top-[4px] -start-[3px] size-[7px] rounded-full bg-brand" />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      {createPortal(
        <DragOverlay dropAnimation={null}>
          {drag.source && (
            <AppointmentBlockOverlay
              clash={target && !target.invalid ? target.clashes[0]?.title : undefined}
              face={drag.source.face}
              timeLabel={
                target && !target.invalid
                  ? rangeLabel(target.start, target.end)
                  : rangeLabel(drag.source.face.start, drag.source.face.end)
              }
            />
          )}
        </DragOverlay>,
        document.body,
      )}
    </DndContext>
  );
}

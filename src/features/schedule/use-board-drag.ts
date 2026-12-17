import {
  type Announcements,
  type DragMoveEvent,
  type DragStartEvent,
  MouseSensor,
  type ScreenReaderInstructions,
  type SensorDescriptor,
  type SensorOptions,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { startOfDay } from "date-fns";
import { useCallback, useMemo, useRef, useState } from "react";
import type { Appointment } from "@/types";
import type { BlockFace } from "./appointment-block";
import { isDropped } from "./selectors";
import { atMinutes, PX_PER_MINUTE, rangeLabel, snap, span, type TimeAxis } from "./time";

const INSTRUCTIONS: ScreenReaderInstructions = {
  draggable:
    "Drag with a mouse, or long-press on a touch screen, to move this appointment to another time or person. Or press Enter to open it and change the time and crew there.",
};

/**
 * Sensor options live outside the component: `useSensor` memoises on the options object, and new ones every
 * render made new sensors — and so a new dnd-kit context that re-rendered every block and column on each board
 * render (the drop, the save, every snapped move, the clock's tick), whatever their memos said.
 */
const MOUSE_OPTIONS = { activationConstraint: { distance: 6 } };
/** A long press on touch screens, so a swipe still scrolls the board. */
const TOUCH_OPTIONS = { activationConstraint: { delay: 220, tolerance: 8 } };

/** The copy of a block being dragged: which appointment, from whose column. */
export interface DragSource {
  face: BlockFace;
  memberId: string;
}

/** Where the dragged block would land right now (snapped to 15 minutes). */
export interface DragTarget {
  memberId: string;
  start: number;
  end: number;
  /** What the person already has in that window. */
  clashes: Appointment[];
  /** The person is already on this appointment: dropping there changes nothing. */
  invalid: boolean;
}

/** A finished drag that changes something. */
export interface BoardMove {
  appointment: Appointment;
  fromMemberId: string;
  toMemberId: string;
  /** Minutes past midnight. */
  start: number;
  end: number;
}

/** What a drop changes, as the store's update: new times, and the dragged column's person swapped for the target's. */
export interface MoveChanges {
  start: string;
  end: string;
  assigneeIds?: string[];
}

/** The store changes for a drop — the same for the block shown landing and for the move that is saved. */
export function moveChanges({ appointment, fromMemberId, toMemberId, start, end }: BoardMove): MoveChanges {
  const day = startOfDay(new Date(appointment.start));
  const changes: MoveChanges = { start: atMinutes(day, start).toISOString(), end: atMinutes(day, end).toISOString() };
  if (toMemberId !== fromMemberId) {
    changes.assigneeIds = [...new Set(appointment.assigneeIds.map((id) => (id === fromMemberId ? toMemberId : id)))];
  }
  return changes;
}

interface DragData {
  appointmentId: string;
  memberId: string;
}

function isDragData(value: unknown): value is DragData {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as DragData).appointmentId === "string" &&
    typeof (value as DragData).memberId === "string"
  );
}

export interface BoardDrag {
  sensors: SensorDescriptor<SensorOptions>[];
  /** What screen readers hear while a block is moved, in words a dispatcher would use. */
  accessibility: { announcements: Announcements; screenReaderInstructions: ScreenReaderInstructions };
  source: DragSource | null;
  target: DragTarget | null;
  onDragStart: (event: DragStartEvent) => void;
  onDragMove: (event: DragMoveEvent) => void;
  onDragEnd: () => void;
  onDragCancel: () => void;
  /** True right after a drop, so the click that ends a drag does not also open the block. */
  justDropped: () => boolean;
  /** Clears a drag that dnd-kit ended without an end or cancel event (released before its pick-up rendered). */
  release: () => void;
}

/**
 * Drag to reschedule (vertical, snapped to 15 minutes) and reassign (across
 * columns). The vertical offset comes from dnd-kit's scroll-adjusted delta, so
 * auto-scrolling the board while dragging still lands on the right time.
 * State only changes when the snapped target does, so a drag re-renders the
 * board a handful of times, not on every pointer move.
 */
export function useBoardDrag({
  faceOf,
  appointmentsOf,
  nameOf,
  axis,
  onMove,
  onPickUp,
}: {
  /** The face of a block copy: appointment id + column. */
  faceOf: (appointmentId: string, memberId: string) => BlockFace | undefined;
  /** Everything in a person's column that day. */
  appointmentsOf: (memberId: string) => readonly Appointment[];
  /** A column's person, for announcements. */
  nameOf: (memberId: string) => string;
  axis: TimeAxis;
  onMove: (move: BoardMove) => void;
  /** Runs before a block is picked up (the board saves a drop still landing first). */
  onPickUp?: () => void;
}): BoardDrag {
  const sensors = useSensors(useSensor(MouseSensor, MOUSE_OPTIONS), useSensor(TouchSensor, TOUCH_OPTIONS));
  const [source, setSource] = useState<DragSource | null>(null);
  const [target, setTarget] = useState<DragTarget | null>(null);
  const sourceRef = useRef<DragSource | null>(null);
  const targetRef = useRef<DragTarget | null>(null);
  /** How the last drag ended, for the screen-reader announcement that follows the handler. */
  const outcomeRef = useRef("");
  /** `performance.now()` of the last drop: a monotonic clock, so a changed (or frozen) wall clock can't swallow clicks. */
  const droppedAt = useRef(Number.NEGATIVE_INFINITY);

  const update = useCallback((next: DragTarget | null) => {
    const previous = targetRef.current;
    if (previous?.memberId === next?.memberId && previous?.start === next?.start) return;
    targetRef.current = next;
    setTarget(next);
  }, []);

  const reset = useCallback(() => {
    sourceRef.current = null;
    targetRef.current = null;
    droppedAt.current = performance.now();
    setSource(null);
    setTarget(null);
  }, []);

  const onDragStart = useCallback(
    (event: DragStartEvent) => {
      onPickUp?.();
      const data = event.active.data.current;
      if (!isDragData(data)) return;
      const face = faceOf(data.appointmentId, data.memberId);
      if (!face) return;
      const next = { face, memberId: data.memberId };
      sourceRef.current = next;
      targetRef.current = null;
      setSource(next);
    },
    [faceOf, onPickUp],
  );

  const onDragMove = useCallback(
    (event: DragMoveEvent) => {
      const drag = sourceRef.current;
      const overId = event.over?.id;
      if (!drag || typeof overId !== "string") {
        update(null);
        return;
      }
      const { face } = drag;
      const length = face.end - face.start;
      const start = Math.min(axis.end - length, Math.max(axis.start, snap(face.start + event.delta.y / PX_PER_MINUTE)));
      const end = start + length;
      const clashes = appointmentsOf(overId).filter((appointment) => {
        if (appointment.id === face.appointment.id || isDropped(appointment)) return false;
        const range = span(appointment);
        return range.start < end && start < range.end;
      });
      const invalid = overId !== drag.memberId && face.appointment.assigneeIds.includes(overId);
      update({ memberId: overId, start, end, clashes, invalid });
    },
    [appointmentsOf, axis.end, axis.start, update],
  );

  const onDragEnd = useCallback(() => {
    const drag = sourceRef.current;
    const landing = targetRef.current;
    reset();
    if (!drag) return;
    const { title } = drag.face.appointment;
    if (!landing || landing.invalid || (landing.start === drag.face.start && landing.memberId === drag.memberId)) {
      outcomeRef.current = `${title} was put back where it was.`;
      return;
    }
    outcomeRef.current = `${title} moved to ${nameOf(landing.memberId)}, ${rangeLabel(landing.start, landing.end)}.`;
    onMove({
      appointment: drag.face.appointment,
      fromMemberId: drag.memberId,
      toMemberId: landing.memberId,
      start: landing.start,
      end: landing.end,
    });
  }, [nameOf, onMove, reset]);

  const onDragCancel = useCallback(() => {
    const title = sourceRef.current?.face.appointment.title ?? "The appointment";
    outcomeRef.current = `Move cancelled. ${title} stays where it was.`;
    reset();
  }, [reset]);

  const justDropped = useCallback(() => performance.now() - droppedAt.current < 300, []);

  const release = useCallback(() => {
    if (!sourceRef.current) return;
    outcomeRef.current = "";
    reset();
  }, [reset]);

  // Announcements run right after the handlers above, so they read what those just worked out.
  const accessibility = useMemo(() => {
    const announcements: Announcements = {
      onDragStart: () => `Picked up ${sourceRef.current?.face.appointment.title ?? "the appointment"}.`,
      onDragOver: ({ over }) => (over ? `Over ${nameOf(String(over.id))}'s column.` : "Not over a column."),
      onDragEnd: () => outcomeRef.current,
      onDragCancel: () => outcomeRef.current,
    };
    return { announcements, screenReaderInstructions: INSTRUCTIONS };
  }, [nameOf]);

  return { sensors, accessibility, source, target, onDragStart, onDragMove, onDragEnd, onDragCancel, justDropped, release };
}

/**
 * Keyboard and screen-reader support for the jobs board: arrow keys hop a
 * picked-up card from column to column, and every step is announced in words.
 */
import type {
  Active,
  Announcements,
  Collision,
  CollisionDetection,
  KeyboardCoordinateGetter,
  Over,
  ScreenReaderInstructions,
  UniqueIdentifier,
} from "@dnd-kit/core";
import { pointerWithin, rectIntersection } from "@dnd-kit/core";
import { JOB_STATUS } from "@/data/labels";
import type { JobStatus } from "@/types";
import { type CardDragData, type ColumnDropData, columnId } from "./board-column";

export function cardData(active: Active | null): CardDragData | undefined {
  const data = active?.data.current;
  return data?.type === "job" ? (data as CardDragData) : undefined;
}

export function columnStatus(over: Over | null): JobStatus | undefined {
  const data = over?.data.current;
  return data?.type === "column" ? (data as ColumnDropData).status : undefined;
}

/**
 * One array per column, handed back while the card stays over it: a new array on every pointer move would
 * re-render everything that reads dnd-kit's context, for nothing.
 */
const STABLE = new Map<UniqueIdentifier, Collision[]>();
const NONE: Collision[] = [];
function stable(hits: Collision[]): Collision[] {
  const id = hits[0]?.id;
  if (id === undefined) return NONE;
  let held = STABLE.get(id);
  if (!held) {
    held = [{ id }];
    STABLE.set(id, held);
  }
  return held;
}

/** Where the pointer is when there is one; otherwise (keyboard) the column the card overlaps most. */
export const boardCollisions: CollisionDetection = (args) => {
  if (args.pointerCoordinates) {
    const hits = pointerWithin(args);
    if (hits.length > 0) return stable(hits);
  }
  return stable(rectIntersection(args));
};

/** Left / right move the card to the neighbouring column, just under its header. */
export function columnHopper(columnIds: readonly string[]): KeyboardCoordinateGetter {
  return (event, { context }) => {
    if (event.code !== "ArrowLeft" && event.code !== "ArrowRight") return undefined;
    event.preventDefault();
    const { active, over, collisionRect, droppableRects } = context;
    if (!active || !collisionRect) return undefined;
    const status = cardData(active)?.status;
    const from = over ? String(over.id) : status ? columnId(status) : "";
    const index = columnIds.indexOf(from);
    const next = columnIds[index + (event.code === "ArrowRight" ? 1 : -1)];
    const rect = next ? droppableRects.get(next) : undefined;
    if (!rect) return undefined;
    return { x: rect.left + Math.max(0, (rect.width - collisionRect.width) / 2), y: rect.top + 44 };
  };
}

export const screenReaderInstructions: ScreenReaderInstructions = {
  draggable:
    "Press Space to pick up the job. Use the left and right arrow keys to move it between status columns, then press Space to drop it there or Escape to cancel. Press Enter to open the job.",
};

const statusLabel = (status: JobStatus | undefined): string => (status ? JOB_STATUS[status].label : "its column");

export const announcements: Announcements = {
  onDragStart({ active }) {
    const card = cardData(active);
    return card ? `Picked up ${card.number}, currently ${statusLabel(card.status).toLowerCase()}.` : undefined;
  },
  onDragOver({ active, over }) {
    const card = cardData(active);
    if (!card) return undefined;
    const to = columnStatus(over);
    return to ? `${card.number} is over ${statusLabel(to)}.` : `${card.number} is not over a column.`;
  },
  onDragEnd({ active, over }) {
    const card = cardData(active);
    if (!card) return undefined;
    const to = columnStatus(over);
    if (!to || to === card.status) return `${card.number} dropped. Its status did not change.`;
    if (to === "completed") return `${card.number} dropped on Completed. Confirm to mark it completed.`;
    return `${card.number} moved to ${statusLabel(to)}.`;
  },
  onDragCancel({ active }) {
    const card = cardData(active);
    return card ? `Moving ${card.number} was cancelled. It stays ${statusLabel(card.status).toLowerCase()}.` : undefined;
  },
};

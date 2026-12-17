import {
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  type DropAnimationFunction,
  type DropAnimationFunctionArguments,
  KeyboardSensor,
  type KeyboardSensorOptions,
  MeasuringStrategy,
  MouseSensor,
  type PointerSensorOptions,
  type SensorProps,
  TouchSensor,
  type Translate,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { MotionConfig } from "motion/react";
import { type ReactElement, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { afterPaint } from "@/features/pipeline/lib/after-paint";
import { prepareHoverShield, releaseHoverShield, shieldHover } from "@/features/pipeline/lib/hover-shield";
import { useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";
import { useWorkspaceActions } from "@/store";
import type { JobStatus } from "@/types";
import { type JobRow, sortColumn } from "../lib/rows";
import { CompleteJobDialog } from "../parts/complete-job-dialog";
import {
  announcements,
  boardCollisions,
  cardData,
  columnHopper,
  columnStatus,
  screenReaderInstructions,
} from "./board-a11y";
import { BoardColumn, columnId } from "./board-column";
import { JOB_CARD_SURFACE, JobCardContent } from "./job-card";
import { createJobsDrag, type Point } from "./jobs-drag";

/** Finished columns show the most recent work; "View all" opens the rest in the table. */
const FINISHED_CAP = 8;

/** How long a dropped card takes to land; its move is saved once it has. */
const DROP_MS = 220;
const DROP_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";
/** A landing that never hears from its animation (dnd-kit skipped it) still lands. */
const LANDING_FALLBACK_MS = DROP_MS + 160;

function transformOf({ x, y, scaleX, scaleY }: DropAnimationFunctionArguments["transform"]): string {
  return `translate3d(${x}px, ${y}px, 0) scaleX(${scaleX}) scaleY(${scaleY})`;
}

/**
 * The overlay eases onto the card's own element (dnd-kit's default drop, with the card unseen meanwhile);
 * `onLanded` runs in the task the animation ends in, before the overlay goes and the card shows. The card
 * hides and shows at once (its own transitions held a frame): the overlay covers it exactly, so a fade only
 * showed a dip where the card lands — and cost the frames of two more animations.
 */
function dropOnto(args: DropAnimationFunctionArguments, onLanded: () => void): Promise<void> {
  const { active, dragOverlay, transform } = args;
  const node = active.node;
  const { opacity, transition } = node.style;
  node.style.transition = "none";
  node.style.opacity = "0";
  const animation = dragOverlay.node.animate(
    [
      { transform: transformOf(transform) },
      {
        transform: transformOf({
          ...transform,
          x: transform.x - (dragOverlay.rect.left - active.rect.left),
          y: transform.y - (dragOverlay.rect.top - active.rect.top),
        }),
      },
    ],
    { duration: DROP_MS, easing: DROP_EASING, fill: "forwards" },
  );
  return new Promise((resolve) => {
    animation.onfinish = () => {
      onLanded();
      node.style.opacity = opacity;
      // Its transitions come back once the shown card has been painted (nothing left to animate by then).
      afterPaint(() => {
        node.style.transition = transition;
      });
      resolve();
    };
  });
}

/**
 * Columns are measured when a drag starts (keyboard drags hop between them by their rects), not again at
 * the drop: "always" re-measured every column in the drop's own task.
 */
const MEASURING = { droppable: { strategy: MeasuringStrategy.WhileDragging } };

const COLUMN_CLASS = "w-[84%] sm:w-auto sm:min-w-[12.5rem] sm:max-w-sm sm:flex-1 sm:basis-0";

const KEYBOARD_CODES = { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] };

interface DirectSensorOptions extends PointerSensorOptions {
  /** Receives every move instead of dnd-kit: where the pointer is, and how far from where it picked up. */
  onDirectMove: (at: Point, delta: Point) => void;
}

/**
 * The mouse and touch sensors hand their moves to the board's drag helper (`jobs-drag.ts`) rather than to
 * dnd-kit's state, whose re-render on every move re-renders the whole board. dnd-kit still starts, ends and
 * cancels the drag, and drives keyboard drags as before.
 */
function direct(props: SensorProps<DirectSensorOptions>): SensorProps<DirectSensorOptions> {
  const { onDirectMove } = props.options;
  let origin: Translate | null = null;
  return {
    ...props,
    onStart(initial) {
      origin = initial;
      props.onStart(initial);
    },
    onMove(at) {
      if (origin) onDirectMove(at, { x: at.x - origin.x, y: at.y - origin.y });
    },
  };
}

class DirectMouseSensor extends MouseSensor {
  constructor(props: SensorProps<DirectSensorOptions>) {
    super(direct(props));
  }
}

class DirectTouchSensor extends TouchSensor {
  constructor(props: SensorProps<DirectSensorOptions>) {
    super(direct(props));
  }
}

const ACCESSIBILITY = { announcements, screenReaderInstructions };

const GLIDE: KeyframeAnimationOptions = { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" };
const SLOT_FADE: KeyframeAnimationOptions = { duration: 150, easing: "cubic-bezier(0.22, 1, 0.36, 1)" };

/** Where every card on the board is now (viewport coordinates), by job id. */
function cardRects(board: HTMLElement | null): Map<string, DOMRect> | null {
  if (!board) return null;
  const rects = new Map<string, DOMRect>();
  for (const node of board.querySelectorAll<HTMLElement>("[data-job-card]")) {
    rects.set(node.dataset.jobCard ?? "", node.getBoundingClientRect());
  }
  return rects;
}

/** Where a card is headed: while it is dragged, and while its completion waits for a yes. */
interface Placement {
  jobId: string;
  status: JobStatus;
}

export interface JobsBoardProps {
  /** Jobs after search, industry and technician filters. */
  rows: JobRow[];
  /** Columns to show, in order. */
  statuses: readonly JobStatus[];
  showModule: boolean;
  onViewAll: (status: JobStatus) => void;
}

export function JobsBoard({ rows, statuses, showModule, onViewAll }: JobsBoardProps): ReactElement {
  const actions = useWorkspaceActions();
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  /** A dropped card still flying into its new column: it keeps its slot's look until it has landed. */
  const [landingId, setLandingId] = useState<string | null>(null);
  const lastDragEnd = useRef(0);

  const byId = useMemo(() => new Map(rows.map((row) => [row.job.id, row])), [rows]);

  const board = useRef<HTMLDivElement>(null);
  /** Card positions before the columns last changed, for the glide to the new ones. */
  const before = useRef<Map<string, DOMRect> | null>(null);
  /** The card in the air and its column; whether a pointer (not the keyboard) carries it, and a mouse or pen. */
  const carried = useRef<{ jobId: string; from: JobStatus | undefined } | null>(null);
  const byPointer = useRef(false);
  const byMouse = useRef(false);
  /** A dropped card's move, saved once it has landed (see `handleDragEnd`); `cancel` drops its next step. */
  const pendingMove = useRef<{ jobId: string; to: JobStatus; landed: boolean; cancel: () => void } | null>(null);

  // A column keeps its array while it shows the same rows, so a card changing column re-renders two columns.
  const previousColumns = useRef(new Map<JobStatus, JobRow[]>());
  const columns = useMemo(() => {
    const now = Date.now();
    const shown = new Map<JobStatus, JobRow[]>();
    let moved = previousColumns.current.size !== statuses.length;
    const next = statuses.map((status) => {
      const inColumn = rows.filter(
        (row) => (placement?.jobId === row.job.id ? placement.status : row.job.status) === status,
      );
      const sorted = sortColumn(status, inColumn, now);
      const capped = status === "completed" || status === "invoiced" ? sorted.slice(0, FINISHED_CAP) : sorted;
      const before = previousColumns.current.get(status);
      const same = before && before.length === capped.length && before.every((row, i) => row === capped[i]);
      // A card whose job changed but whose place did not (a saved drop) moves nothing.
      if (!same && !(before && before.length === capped.length && before.every((row, i) => row.job.id === capped[i].job.id))) {
        moved = true;
      }
      shown.set(status, same ? before : capped);
      return {
        status,
        rows: same ? before : capped,
        total: inColumn.length,
        value: inColumn.reduce((sum, row) => sum + row.job.revenue, 0),
      };
    });
    previousColumns.current = shown;
    // The board still shows the old order here: note where every card is (see the glide below) — only when
    // a card changes place: reading positions is a layout of the whole page when it is not clean.
    before.current = moved ? cardRects(board.current) : null;
    return next;
  }, [rows, statuses, placement]);

  // Cards whose place changed glide from the old one — making room for a card in the air, after a drop, a
  // filter, a segment (FLIP on the Web Animations API: measured once before and once after, then the
  // compositor plays it). The slot of the card in the air does not travel: it fades in where it lands.
  useLayoutEffect(() => {
    const old = before.current;
    before.current = null;
    if (!old || !board.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const inAir = carried.current?.jobId;
    const height = window.innerHeight;
    const seen = (rect: DOMRect): boolean => rect.bottom > 0 && rect.top < height;
    // Every read first, then every write: an animation started between two reads would force a layout.
    const glides: Array<{ node: HTMLElement; dx: number; dy: number }> = [];
    for (const node of board.current.querySelectorAll<HTMLElement>("[data-job-card]")) {
      const from = old.get(node.dataset.jobCard ?? "");
      if (!from) continue;
      const to = node.getBoundingClientRect();
      const dx = from.left - to.left;
      const dy = from.top - to.top;
      // Only what can be seen glides: a card below the fold just takes its new place.
      if ((Math.abs(dx) >= 1 || Math.abs(dy) >= 1) && (seen(from) || seen(to))) glides.push({ node, dx, dy });
    }
    for (const { node, dx, dy } of glides) {
      if (node.dataset.jobCard === inAir) node.animate([{ opacity: 0 }, { opacity: 1 }], SLOT_FADE);
      else node.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0, 0)" }], GLIDE);
    }
  }, [columns]);

  /** The card goes to a column (shown there at once, as the dashed slot it will land in). */
  const place = useCallback((jobId: string, from: JobStatus | undefined, to: JobStatus | undefined) => {
    setPlacement((previous) => {
      if (!to || to === from) return null;
      return previous?.jobId === jobId && previous.status === to ? previous : { jobId, status: to };
    });
  }, []);

  // Pointer drags: React hears about the drag only when the card changes column. The column lights up at
  // once and the card's slot moves there on the next frame, so the two halves never share a frame.
  const [hover, setHover] = useState<JobStatus | null>(null);
  const slotFrame = useRef(0);
  const [drag] = useState(() =>
    createJobsDrag((status) => {
      setHover(status);
      cancelAnimationFrame(slotFrame.current);
      // (A pointer event and the animation frames it schedules run in the same frame: wait one more.)
      slotFrame.current = requestAnimationFrame(() => {
        slotFrame.current = requestAnimationFrame(() => {
          if (carried.current) place(carried.current.jobId, carried.current.from, status);
        });
      });
    }),
  );

  /** Saves a dropped card's move now (it has landed, another drag starts, or the board goes away). */
  const commitMove = useCallback(
    (render = true) => {
      const move = pendingMove.current;
      if (!move) return;
      pendingMove.current = null;
      move.cancel();
      // One render: the store's new status and the end of the placement that showed it until now.
      if (render) {
        flushSync(() => {
          actions.setJobStatus(move.jobId, move.to);
          setPlacement(null);
          setLandingId(null);
        });
      } else actions.setJobStatus(move.jobId, move.to);
    },
    [actions],
  );

  /** The overlay has landed: the card shows as itself (no longer its slot), and the move is saved a frame later. */
  const land = useCallback(() => {
    const move = pendingMove.current;
    if (!move || move.landed) return;
    move.landed = true;
    move.cancel();
    flushSync(() => setLandingId(null));
    const cancelPaint = afterPaint(() => commitMove());
    move.cancel = cancelPaint;
  }, [commitMove]);

  const dropAnimation = useCallback<DropAnimationFunction>((args) => dropOnto(args, land), [land]);

  // Leaving the page mid-drag: no slot moves on a board that is gone; a card still landing is saved.
  useEffect(() => {
    prepareHoverShield();
    return () => {
      commitMove(false);
      cancelAnimationFrame(slotFrame.current);
      drag.release();
      releaseHoverShield();
    };
  }, [commitMove, drag]);

  const hopper = useMemo(() => columnHopper(statuses.map(columnId)), [statuses]);
  // Stable options: new ones would make new sensors, and so a new dnd-kit context for every card.
  const sensorOptions = useMemo(() => {
    const onDirectMove = (at: Point, delta: Point): void => drag.pointer(at, delta);
    return {
      mouse: { activationConstraint: { distance: 5 }, onDirectMove } satisfies DirectSensorOptions,
      touch: { activationConstraint: { delay: 200, tolerance: 6 }, onDirectMove } satisfies DirectSensorOptions,
      keyboard: { coordinateGetter: hopper, keyboardCodes: KEYBOARD_CODES } satisfies KeyboardSensorOptions,
    };
  }, [drag, hopper]);
  const sensors = useSensors(
    useSensor(DirectMouseSensor, sensorOptions.mouse),
    useSensor(DirectTouchSensor, sensorOptions.touch),
    useSensor(KeyboardSensor, sensorOptions.keyboard),
  );

  // A drop ends with a click on whatever is under the pointer; it must not open the job.
  const shouldIgnoreClick = useCallback(() => Date.now() - lastDragEnd.current < 300, []);

  const handleDragStart = ({ active, activatorEvent }: DragStartEvent): void => {
    // A card still landing is saved before another is picked up.
    commitMove();
    releaseHoverShield();
    const jobId = String(active.id);
    carried.current = { jobId, from: cardData(active)?.status };
    byPointer.current = !(activatorEvent instanceof KeyboardEvent);
    byMouse.current = activatorEvent instanceof MouseEvent;
    if (byPointer.current && board.current) drag.begin(board.current);
    setActiveId(jobId);
    setPlacement(null);
  };

  // Keyboard drags: dnd-kit's own moves find the column (a pointer drag's column comes from the helper).
  const handleDragOver = ({ active, over }: DragOverEvent): void => {
    if (byPointer.current) return;
    place(String(active.id), cardData(active)?.status, columnStatus(over));
  };

  const handleDragEnd = ({ active, over }: DragEndEvent): void => {
    lastDragEnd.current = Date.now();
    setActiveId(null);
    const from = cardData(active)?.status;
    const to = byPointer.current ? (drag.column() ?? from) : columnStatus(over);
    const resting = drag.pointerAt();
    drag.release();
    cancelAnimationFrame(slotFrame.current);
    setHover(null);
    carried.current = null;
    const jobId = String(active.id);
    if (!to || to === from) {
      setPlacement(null);
      return;
    }
    if (to === "completed") {
      // The card waits in Completed until the office confirms.
      setPlacement({ jobId, status: to });
      setConfirmId(jobId);
      return;
    }
    if (byPointer.current && !reducedMotion) {
      // The card is shown in its new column, still as the slot it lands in (nothing on the board changes at
      // the drop: the drop animation's own measuring then restyles next to nothing); the overlay flies there,
      // and once it has landed the card shows as itself and, a painted frame later, the move is saved (store,
      // sync, toast, the page's counts) — never in the drop's frames.
      setPlacement((previous) => (previous?.jobId === jobId && previous.status === to ? previous : { jobId, status: to }));
      setLandingId(jobId);
      // The mouse rests over the board while the card lands under it: no hover fades in meanwhile.
      if (byMouse.current && resting) shieldHover(resting);
      const fallback = window.setTimeout(land, LANDING_FALLBACK_MS);
      pendingMove.current = { jobId, to, landed: false, cancel: () => window.clearTimeout(fallback) };
      return;
    }
    actions.setJobStatus(jobId, to);
    setPlacement(null);
  };

  const handleDragCancel = (): void => {
    lastDragEnd.current = Date.now();
    drag.release();
    cancelAnimationFrame(slotFrame.current);
    setHover(null);
    carried.current = null;
    setActiveId(null);
    setPlacement(null);
  };

  const activeRow = activeId ? byId.get(activeId) : undefined;
  const confirmJob = confirmId ? byId.get(confirmId)?.job : undefined;
  // A pointer drag lights the column under the pointer (another than the card's own); the keyboard, its slot.
  const pointed = hover && hover !== carried.current?.from ? hover : undefined;
  const target = activeId ? (byPointer.current ? pointed : placement?.status) : undefined;

  return (
    <MotionConfig reducedMotion="user">
      <DndContext
        accessibility={ACCESSIBILITY}
        // The drag helper scrolls the board and the page (dnd-kit never sees a pointer move).
        autoScroll={false}
        collisionDetection={boardCollisions}
        measuring={MEASURING}
        onDragCancel={handleDragCancel}
        onDragEnd={handleDragEnd}
        onDragOver={handleDragOver}
        onDragStart={handleDragStart}
        sensors={sensors}
      >
        <div
          className={cn(
            "-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:snap-none sm:px-0",
            // Phones: a card carried to the edge scrolls the board freely (snapping would pull it back).
            activeId !== null && "snap-none",
          )}
          data-testid="jobs-board"
          ref={board}
        >
          {columns.map((column) => (
            <BoardColumn
              className={COLUMN_CLASS}
              dragging={activeId !== null}
              highlighted={target === column.status}
              key={column.status}
              // Only the column it lands in hears of a landing card (the others keep their props).
              landingId={landingId !== null && column.rows.some((row) => row.job.id === landingId) ? landingId : null}
              onViewAll={onViewAll}
              rows={column.rows}
              shouldIgnoreClick={shouldIgnoreClick}
              showModule={showModule}
              status={column.status}
              total={column.total}
              value={column.value}
            />
          ))}
        </div>
        {createPortal(
          // Only the overlay is promoted to its own layer, and only while a card is in the air.
          <DragOverlay
            className="cursor-grabbing will-change-transform"
            dropAnimation={reducedMotion ? null : dropAnimation}
          >
            {activeRow ? (
              <div
                className={cn(
                  JOB_CARD_SURFACE,
                  "cursor-grabbing shadow-lg/8 ring-1 ring-foreground/6 dark:ring-foreground/10",
                )}
                data-testid="job-card-overlay"
              >
                <JobCardContent row={activeRow} showModule={showModule} />
              </div>
            ) : null}
          </DragOverlay>,
          document.body,
        )}
      </DndContext>
      <CompleteJobDialog
        job={confirmJob}
        onOpenChange={(open) => {
          if (open) return;
          setConfirmId(null);
          setPlacement(null);
        }}
      />
    </MotionConfig>
  );
}

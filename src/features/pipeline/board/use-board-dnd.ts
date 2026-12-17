/**
 * Drag and drop for the pipeline board (dnd-kit core).
 *
 * dnd-kit picks the card up (mouse, pen, touch long-press, keyboard), renders the lifted overlay and plays
 * the drop animation. Everything in between is the drag engine's (`drag-engine.ts`): the pointer sensors
 * hand their moves straight to it, so a pointer move costs one style write on the overlay and some
 * arithmetic — React renders nothing until the card changes column (two highlights) or lands. dnd-kit
 * knows no drop target and a single draggable, a stand-in that a pressed card lends its element to
 * (`card-grab.ts`); its context wraps only that stand-in and the overlay, never the board, so picking up and
 * dropping re-render no card and React never walks the board looking for dnd-kit's readers.
 *
 * State model: the store is the only source of truth. From pick-up until the move is committed the board
 * renders a local `stage → ordered ids` map — the store's own columns while the card is in the air, the
 * final order once it has landed — so the board never shows the old order. The move is committed once,
 * after the card has landed, so the store update never competes with the drop animation.
 *
 * A pointer drop (`Landing`) is spread over several tasks, each painted before the next, so none holds a
 * phone's main thread long enough to show — and the heavy ones run while the overlay is still in the air
 * (on the compositor, which a busy main thread does not stall): at the drop only the overlay starts flying
 * into the dashed slot (the board keeps its drawn state, so nothing is measured or re-rendered); a frame
 * later the column the card left takes its final order (it looks the same: its neighbours already closed
 * the gap); a frame after that the column it lands in renders the card, unseen, over the dashed slot; then
 * the card takes its place in that column's flow while its neighbours trade their displacement for that
 * layout (nothing moves on screen). When the overlay arrives there is only the card to show, and a frame
 * later the move is saved (store, sync, toast). Keyboard drops, drops on Lost and reduced motion settle at
 * once, as before.
 */
import {
  type Announcements,
  type Collision,
  type CollisionDetection,
  type DndContextProps,
  type DragEndEvent,
  type DragStartEvent,
  type DropAnimationFunction,
  type DropAnimationFunctionArguments,
  defaultDropAnimationSideEffects,
  KeyboardSensor,
  type KeyboardCoordinateGetter,
  type KeyboardSensorOptions,
  PointerSensor,
  type PointerSensorOptions,
  type DraggableSyntheticListeners,
  type SensorProps,
  TouchSensor,
  type Translate,
  type UniqueIdentifier,
  useDraggable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { STAGE_BY_ID } from "@/data/pipeline";
import type { LeadStageId } from "@/types";
import { afterPaint } from "../lib/after-paint";
import { flashLead } from "../lib/flash";
import { prepareHoverShield, releaseHoverShield, shieldHover } from "../lib/hover-shield";
import { resolveDropIndex, type StageColumns } from "../lib/selectors";
import type { CardGrab, GrabEvent } from "./card-grab";
import { type BoardDragEngine, createBoardDragEngine, type DragTarget, type KeyStep, type Point } from "./drag-engine";
import { markDropped } from "./drop-guard";

interface DirectSensorOptions extends PointerSensorOptions {
  /** Receives every move instead of dnd-kit: where the pointer is, and how far from where it picked up. */
  onDirectMove: (at: Point, delta: Point) => void;
}

/**
 * The pointer sensors' moves go to the drag engine, not to dnd-kit's state: re-rendering dnd-kit's
 * context on every move (to move the overlay) re-renders, and walks, the whole board in React. dnd-kit
 * still starts, ends and cancels the drag.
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

/** Mouse and pen only: a finger belongs to the TouchSensor's long press, so it can still scroll the board. */
class MousePenSensor extends PointerSensor {
  constructor(props: SensorProps<DirectSensorOptions>) {
    super(direct(props));
  }

  static activators = [
    {
      eventName: "onPointerDown" as const,
      handler: ({ nativeEvent }: ReactPointerEvent, { onActivation }: PointerSensorOptions): boolean => {
        if (!nativeEvent.isPrimary || nativeEvent.button !== 0 || nativeEvent.pointerType === "touch") return false;
        onActivation?.({ event: nativeEvent });
        return true;
      },
    },
  ];
}

/** A long press, then the finger carries the card. */
class FingerSensor extends TouchSensor {
  constructor(props: SensorProps<DirectSensorOptions>) {
    super(direct(props));
  }
}

/** Space picks up and drops; Enter is left to open the lead (it still drops while dragging). */
const KEYBOARD_CODES = { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter", "Tab"] };

const KEY_STEPS: Partial<Record<string, KeyStep>> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
};

/** dnd-kit's only draggable: a stand-in, pointed at whichever card is pressed. */
const CARD_PROXY_ID = "pipeline-card";

/** dnd-kit's id for this board: its spoken instructions get this element id (each card's aria-describedby). */
export const BOARD_DND_ID = "pipeline-board-instructions";

const PROXY_ATTRIBUTES = { roleDescription: "draggable lead" };

/** What the stand-in draggable lends a pressed card: its activators and its node refs. */
export interface CardProxy {
  listeners: DraggableSyntheticListeners;
  setNodeRef: (element: HTMLElement | null) => void;
  setActivatorNodeRef: (element: HTMLElement | null) => void;
}

/**
 * The stand-in draggable (renders nothing). It lives inside <DndContext> and hands its activators and refs
 * to the board through `proxy`.
 */
export function DragProxy({ proxy }: { proxy: RefObject<CardProxy | null> }): null {
  const { listeners, setNodeRef, setActivatorNodeRef } = useDraggable({
    id: CARD_PROXY_ID,
    attributes: PROXY_ATTRIBUTES,
  });
  useLayoutEffect(() => {
    proxy.current = { listeners, setNodeRef, setActivatorNodeRef };
  }, [proxy, listeners, setNodeRef, setActivatorNodeRef]);
  return null;
}

/**
 * dnd-kit has no drop target to find: the drag engine knows the column and the slot. Always this very array,
 * so dnd-kit's context (and what reads it) stays put during a drag.
 */
const NO_COLLISIONS: Collision[] = [];

const FLIP_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";

/** How long the overlay takes to land; the move is committed once it has. */
export const DROP_MS = 240;
const DROP_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";

/** A landing that never hears from its animation (dnd-kit skipped it) still lands. */
const LANDING_FALLBACK_MS = DROP_MS + 160;

type OverlayTransform = DropAnimationFunctionArguments["transform"];

function transformOf({ x, y, scaleX, scaleY }: OverlayTransform): string {
  return `translate3d(${x}px, ${y}px, 0) scaleX(${scaleX}) scaleY(${scaleY})`;
}

/** While the overlay settles, its tilt and shadow ease off (`.is-dropping`) and the card under it stays hidden. */
const SETTLE_SIDE_EFFECTS = defaultDropAnimationSideEffects({
  className: { dragOverlay: "is-dropping" },
  styles: { active: { opacity: "0" } },
});

/**
 * dnd-kit's default drop: the overlay eases onto the card's own element, wherever it now is (a drop back in
 * place, a cancel, a keyboard drop, a drop on Lost).
 */
function dropOnto(args: DropAnimationFunctionArguments): Promise<void> | undefined {
  const { active, dragOverlay, transform } = args;
  const from = transformOf(transform);
  const to = transformOf({
    ...transform,
    x: transform.x - (dragOverlay.rect.left - active.rect.left),
    y: transform.y - (dragOverlay.rect.top - active.rect.top),
  });
  if (from === to) return undefined;
  const cleanup = SETTLE_SIDE_EFFECTS(args);
  const animation = dragOverlay.node.animate([{ transform: from }, { transform: to }], {
    duration: DROP_MS,
    easing: DROP_EASING,
    fill: "forwards",
  });
  return new Promise((resolve) => {
    animation.onfinish = () => {
      cleanup?.();
      resolve();
    };
  });
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function cardNode(id: string, stage?: LeadStageId): HTMLElement | null {
  const card = `[data-lead-card="${CSS.escape(id)}"]`;
  // While a card lands in another column it is briefly in both: the column says which one.
  return document.querySelector<HTMLElement>(stage ? `[data-board-column="${stage}"] ${card}` : card);
}

/** A pointer drop on its way into its slot, and the move it saves once it is there. */
interface Landing {
  id: string;
  from: LeadStageId;
  to: LeadStageId;
  /** The board's order with the card in its new place. */
  settled: StageColumns;
  /** Its place among all of the column's leads (filters ignored), for the store. */
  index: number;
  /** The overlay's final translate: from where the card was picked up to the dashed slot. */
  delta: Point;
  /**
   * Done so far: the column it lands in holds it (unseen) over its slot, then in its place in the column's
   * flow (`seated`); the column it left shows its final order; the card is in place and seen; the move is saved.
   */
  prepared: boolean;
  seated: boolean;
  leftShown: boolean;
  landed: boolean;
  saved: boolean;
  /** The card's element in its slot while it waits, unseen, for the overlay. */
  card: HTMLElement | null;
  /** Ends dnd-kit's drop animation (dnd-kit then takes the overlay away). */
  releaseOverlay: (() => void) | null;
  /** The next step waiting for a frame or a timer, and the fallback for a landing never animated. */
  cancelStep: (() => void) | null;
  fallback: number;
}

export interface BoardDndOptions {
  /** The board's scroller (holds the columns). */
  board: RefObject<HTMLElement | null>;
  /** Visible lead ids per stage from the store. */
  columns: StageColumns;
  /** Every lead id per stage from the store, filters ignored. */
  fullColumns: StageColumns;
  /** Commit a move (not Lost). */
  onMove: (leadId: string, stage: LeadStageId, index: number) => void;
  /** A drop on Lost: ask for the reason, then call `settle`. */
  onDropOnLost: (leadId: string, index: number, settle: (confirmed: boolean) => void) => void;
  /** "Paul Dalton’s lead" — for screen-reader announcements. */
  describe: (leadId: string) => string;
  /** The overlay animates into place (false under reduced motion: everything settles at once). */
  animateDrop: boolean;
}

export interface BoardDnd {
  /** What the board renders: the drag map from pick-up until the move is committed, else the store. */
  columns: StageColumns;
  activeId: string | null;
  /** A drop on Lost is waiting for its reason. */
  holdingLost: boolean;
  /** A card is in the air. */
  dragging: boolean;
  /** The engine: the columns read the column under the card from it and re-measure through it. */
  engine: BoardDragEngine;
  /** For <DragProxy> inside <DndContext>. */
  proxy: RefObject<CardProxy | null>;
  /** For the cards (CardGrabContext): stable for the life of the board. */
  cardGrab: CardGrab;
  /** For <DragOverlay dropAnimation>: null under reduced motion. */
  dropAnimation: DropAnimationFunction | null;
  /** Spread on <DndContext>. */
  contextProps: Pick<
    DndContextProps,
    | "id"
    | "sensors"
    | "collisionDetection"
    | "autoScroll"
    | "onDragStart"
    | "onDragEnd"
    | "onDragCancel"
    | "accessibility"
  >;
}

interface Placement {
  stage: LeadStageId;
  slot: number;
  /** Cards in the column, the dragged one included. */
  of: number;
}

export function useBoardDnd(options: BoardDndOptions): BoardDnd {
  const [engine] = useState(createBoardDragEngine);
  const [dragColumns, setDragColumns] = useState<StageColumns | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [holdingLost, setHoldingLost] = useState(false);

  // Authoritative copies for event handlers and collision detection, which run between renders.
  const dragRef = useRef<StageColumns | null>(null);
  const origin = useRef<DragTarget | null>(null);
  /** The stand-in draggable; the card last pressed; the card in the air (or last dropped). */
  const proxy = useRef<CardProxy | null>(null);
  const pressed = useRef<string | null>(null);
  const carried = useRef<string | null>(null);
  const inAir = useRef(false);
  /** Where the card was announced last, and where it was dropped (read by the announcements). */
  const announced = useRef<string | null>(null);
  const dropped = useRef<Placement | null>(null);
  const flipFrom = useRef<{ id: string; rect: DOMRect } | null>(null);
  const pendingCommit = useRef<{ run: () => void; timer: number } | null>(null);
  /** A pointer drop on its way in (see `Landing`); what started the drag in the air (keyboard, mouse or pen). */
  const landing = useRef<Landing | null>(null);
  const byKeyboard = useRef(false);
  const byMouse = useRef(false);
  const latest = useRef(options);
  useLayoutEffect(() => {
    latest.current = options;
  });

  const setDrag = useCallback((next: StageColumns | null) => {
    dragRef.current = next;
    setDragColumns(next);
  }, []);

  /** `render`: false for a pointer landing — the board learns the drag is over with the saved move (one render, not two). */
  const endDrag = useCallback((render = true) => {
    markDropped();
    inAir.current = false;
    if (render) setActiveId(null);
    origin.current = null;
  }, []);

  /** Points the stand-in draggable at a card's element (and its activator, which keeps keyboard focus). */
  const lend = useCallback((card: HTMLElement | null) => {
    proxy.current?.setNodeRef(card);
    proxy.current?.setActivatorNodeRef(card?.querySelector<HTMLElement>("[data-card-activator]") ?? null);
  }, []);

  const cardGrab = useMemo<CardGrab>(
    () => ({
      grab(event, leadId, kind: GrabEvent) {
        if (inAir.current || !proxy.current) return;
        const card = event.currentTarget.closest<HTMLElement>("[data-lead-card]");
        if (!card) return;
        pressed.current = leadId;
        lend(card);
        proxy.current.listeners?.[kind]?.(event);
      },
      dragging: () => inAir.current,
      describedBy: BOARD_DND_ID,
    }),
    [lend],
  );

  /** Runs a dropped move that is still waiting for its animation. */
  const flushCommit = useCallback(() => {
    const pending = pendingCommit.current;
    if (!pending) return;
    pendingCommit.current = null;
    window.clearTimeout(pending.timer);
    pending.run();
  }, []);

  /* ── a pointer drop, step by step (see `Landing`) ── */

  /**
   * The column the card lands in renders it, unseen, right over the dashed slot (still drawn) and under the
   * overlay (still on its way) — out of the column's flow for now, so its neighbours keep their places: this
   * frame only styles and lays out the new card. A card moving within its own column is the dragged one,
   * already unseen; its neighbours trade their displacement for the new order at once.
   */
  const prepare = useCallback(
    (flight: Landing) => {
      if (flight.prepared) return;
      flight.prepared = true;
      const frozen = dragRef.current;
      if (!frozen) return;
      flushSync(() => setDrag({ ...frozen, [flight.to]: flight.settled[flight.to] }));
      const card = cardNode(flight.id, flight.to);
      flight.card = card;
      if (card && flight.from !== flight.to) {
        // Unseen before it is ever painted, and lying over the slot until it is seated.
        card.style.opacity = "0";
        card.style.position = "absolute";
        card.style.insetInline = "0.5rem";
        card.style.top = "0";
        card.style.transform = `translateY(${engine.slotTop() ?? 0}px)`;
        return;
      }
      flight.seated = true;
      engine.settle(flight.to, true);
    },
    [engine, setDrag],
  );

  /**
   * The unseen card takes its place in the column's flow, and its neighbours trade their displacement for
   * that layout in the same frame: nothing moves on screen. This frame repaints the cards that shifted.
   */
  const seat = useCallback(
    (flight: Landing) => {
      if (flight.seated) return;
      flight.seated = true;
      const card = flight.card;
      if (card) {
        card.style.position = "";
        card.style.insetInline = "";
        card.style.top = "";
        card.style.transform = "";
      }
      engine.settle(flight.to, true);
    },
    [engine],
  );

  /** The column the card left takes its final order. Its neighbours had already closed the gap: nothing moves. */
  const showLeft = useCallback(
    (flight: Landing) => {
      if (flight.leftShown) return;
      flight.leftShown = true;
      const frozen = dragRef.current;
      if (flight.from === flight.to || !frozen) return;
      flushSync(() => setDrag({ ...frozen, [flight.from]: flight.settled[flight.from] }));
      engine.settle(flight.from);
    },
    [engine, setDrag],
  );

  /**
   * The overlay has arrived over the card waiting in its slot: the card shows, the dashed slot and the
   * highlight go, the drag hands the DOM back and dnd-kit takes the overlay away.
   */
  const touchDown = useCallback(
    (flight: Landing) => {
      if (flight.landed) return;
      showLeft(flight);
      prepare(flight);
      seat(flight);
      flight.landed = true;
      window.clearTimeout(flight.fallback);
      if (flight.card) flight.card.style.opacity = "";
      // The column stays lit until the move is saved: its fade starts with the save's own (one wave of frames).
      engine.release(false, true);
      lend(flight.card ?? cardNode(flight.id, flight.to));
      flight.releaseOverlay?.();
      flight.releaseOverlay = null;
    },
    [engine, lend, prepare, seat, showLeft],
  );

  /** Saves the move: the store takes over from the board's own order in the same render. */
  const save = useCallback(
    (flight: Landing, render: boolean) => {
      if (flight.saved) return;
      flight.saved = true;
      if (landing.current === flight) landing.current = null;
      const run = (): void => {
        latest.current.onMove(flight.id, flight.to, flight.index);
        setDrag(null);
        setActiveId(null);
        engine.unlight();
      };
      if (render) flushSync(run);
      else {
        latest.current.onMove(flight.id, flight.to, flight.index);
        engine.unlight();
      }
      flight.card = null;
    },
    [engine, setDrag],
  );

  /** The overlay's animation ended: land in a task of its own, then save once that has been painted. */
  const arrive = useCallback(
    (flight: Landing) => {
      if (flight.landed) return;
      flight.cancelStep?.();
      const timer = window.setTimeout(() => {
        touchDown(flight);
        flight.cancelStep = afterPaint(() => {
          flight.cancelStep = null;
          save(flight, true);
        });
      }, 0);
      flight.cancelStep = () => window.clearTimeout(timer);
    },
    [save, touchDown],
  );

  /**
   * Finishes a landing at once — another card is picked up, or the board goes away. Returns the order the
   * board shows with the card in place. `render`: false while unmounting (no state updates, only the save).
   */
  const finishLanding = useCallback(
    (render: boolean): StageColumns | null => {
      const flight = landing.current;
      if (!flight) return null;
      flight.cancelStep?.();
      flight.cancelStep = null;
      window.clearTimeout(flight.fallback);
      if (render) touchDown(flight);
      else {
        flight.landed = true;
        engine.release(false);
        flight.releaseOverlay?.();
        flight.releaseOverlay = null;
      }
      save(flight, render);
      return flight.settled;
    },
    [engine, save, touchDown],
  );

  // Leaving the page mid-drag or mid-landing still saves the move and hands the DOM back.
  useEffect(() => {
    prepareHoverShield();
    return () => {
      finishLanding(false);
      flushCommit();
      engine.release(false);
      releaseHoverShield();
    };
  }, [engine, finishLanding, flushCommit]);

  // At the drop the card may be a new element (another column): the stand-in follows it, so the overlay lands
  // on it and keyboard focus is handed back to it. Runs before dnd-kit measures it for the drop animation.
  // (A pointer drop's landing points it at the dashed slot, then at the card once it is in place.)
  useLayoutEffect(() => {
    if (activeId || !carried.current || landing.current) return;
    lend(cardNode(carried.current));
  }, [activeId, dragColumns, lend]);

  // A cancelled Lost drop: the card glides from where it rested back to its old slot (FLIP).
  useLayoutEffect(() => {
    const pending = flipFrom.current;
    if (!pending || dragColumns) return;
    flipFrom.current = null;
    const node = cardNode(pending.id);
    if (!node || prefersReducedMotion()) return;
    const now = node.getBoundingClientRect();
    const dx = pending.rect.left - now.left;
    const dy = pending.rect.top - now.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
    node.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0, 0)" }], {
      duration: 320,
      easing: FLIP_EASING,
    });
  }, [dragColumns]);

  // No grabbing cursor on <body>: the overlay under the pointer carries it (it follows the pointer in the same
  // event), and an inherited property on <body> would restyle the whole page at pick-up and again at the drop.

  // The first frame of a drag: the card's own slot turns into the dashed placeholder, in the same frame as
  // the overlay appears (the card itself turns invisible in this render).
  useLayoutEffect(() => {
    if (activeId && origin.current && !engine.target()) engine.show(origin.current);
  }, [activeId, engine]);

  /** Keyboard: arrows step the slot (up / down) or the column (left / right); the engine says where to. */
  const coordinateGetter = useCallback<KeyboardCoordinateGetter>(
    (event) => {
      const direction = KEY_STEPS[event.code];
      if (!direction) return undefined;
      event.preventDefault();
      return engine.step(direction) ?? undefined;
    },
    [engine],
  );

  // Stable options: a new options object would make new sensors, new activators and so a new dnd-kit
  // context — re-rendering every card on any render of the board.
  const sensorOptions = useMemo(() => {
    const onDirectMove = (at: Point, delta: Point): void => engine.pointer(at, delta);
    return {
      pointer: { activationConstraint: { distance: 6 }, onDirectMove } satisfies DirectSensorOptions,
      touch: { activationConstraint: { delay: 220, tolerance: 8 }, onDirectMove } satisfies DirectSensorOptions,
      keyboard: { coordinateGetter, keyboardCodes: KEYBOARD_CODES } satisfies KeyboardSensorOptions,
    };
  }, [coordinateGetter, engine]);
  const sensors = useSensors(
    useSensor(MousePenSensor, sensorOptions.pointer),
    useSensor(FingerSensor, sensorOptions.touch),
    useSensor(KeyboardSensor, sensorOptions.keyboard),
  );

  const collisionDetection = useCallback<CollisionDetection>(() => NO_COLLISIONS, []);

  const onDragStart = useCallback(
    (event: DragStartEvent) => {
      // A card still landing is put in place and saved first (the board must show it before it is measured);
      // its settled map stays the truth until the store catches up.
      const landed = finishLanding(true);
      const landing = landed ?? (pendingCommit.current ? dragRef.current : null);
      flushCommit();
      releaseHoverShield();
      byKeyboard.current = event.activatorEvent instanceof KeyboardEvent;
      // The mouse and pen sensor starts from a pointer event; a finger, from a touch event.
      byMouse.current = event.activatorEvent instanceof PointerEvent;
      const board = latest.current.board.current;
      // dnd-kit only knows its stand-in; the card is the one that was pressed.
      const id = pressed.current;
      carried.current = null;
      const home = board && id ? engine.begin(board, id) : null;
      if (!id || !home) return;
      carried.current = id;
      inAir.current = true;
      origin.current = home;
      announced.current = `${home.stage}:${home.slot}`;
      dropped.current = null;
      // Frozen for the drag (taken as is: the map is never mutated, so untouched columns skip their render).
      setDrag(landing ?? latest.current.columns);
      setActiveId(id);
    },
    [engine, finishLanding, flushCommit, setDrag],
  );

  const reset = useCallback(
    (animate: boolean) => {
      engine.release(animate);
      endDrag();
      setDrag(null);
    },
    [endDrag, engine, setDrag],
  );

  const onDragEnd = useCallback(
    (_event: DragEndEvent) => {
      const current = dragRef.current;
      const start = origin.current;
      const target = engine.target();
      const id = carried.current;
      dropped.current = target ? { ...target, of: engine.count(target.stage) + 1 } : null;
      if (!id || !current || !start || !target || (target.stage === start.stage && target.slot === start.slot)) {
        reset(false);
        return;
      }

      const rest = current[start.stage].filter((item) => item !== id);
      const into = target.stage === start.stage ? rest : current[target.stage];
      const ids = [...into.slice(0, target.slot), id, ...into.slice(target.slot)];
      const settled = { ...current, [start.stage]: rest, [target.stage]: ids };
      const index = resolveDropIndex(latest.current.fullColumns[target.stage], ids, id);

      // A pointer drop with motion lands step by step (see `Landing`): for now only the overlay moves.
      const slot = engine.landingSlot();
      const resting = engine.pointerAt();
      const delta =
        latest.current.animateDrop && !byKeyboard.current && target.stage !== "lost" && slot ? engine.land() : null;
      if (delta && slot) {
        // The mouse rests over the board while the card lands under it: no hover fades in meanwhile.
        if (byMouse.current && resting) shieldHover(resting);
        const flight: Landing = {
          id,
          from: start.stage,
          to: target.stage,
          settled,
          index,
          delta,
          prepared: false,
          seated: false,
          leftShown: false,
          landed: false,
          saved: false,
          card: null,
          releaseOverlay: null,
          cancelStep: null,
          fallback: 0,
        };
        landing.current = flight;
        // dnd-kit measures (and would scroll to) its draggable before the drop animation: the slot, on screen.
        proxy.current?.setNodeRef(slot);
        // The board itself does not re-render at the drop: it hears the drag is over with the saved move.
        endDrag(false);
        // Mid-flight, one change per painted frame: the column it left takes its final order (the card is in
        // one column at a time), the card goes into the column it lands in, then into that column's flow.
        flight.cancelStep = afterPaint(() => {
          showLeft(flight);
          flight.cancelStep = afterPaint(() => {
            prepare(flight);
            flight.cancelStep = afterPaint(() => {
              flight.cancelStep = null;
              seat(flight);
            });
          });
        });
        flight.fallback = window.setTimeout(() => arrive(flight), LANDING_FALLBACK_MS);
        return;
      }

      // The board shows the final order while the overlay lands in it; the transforms go in the same frame.
      engine.release(false);
      setDrag(settled);
      endDrag();

      if (target.stage === "lost" && start.stage !== "lost") {
        // The card rests in Lost while the dialog asks why; the map stays until it is answered.
        setHoldingLost(true);
        latest.current.onDropOnLost(id, index, (confirmed) => {
          if (!confirmed) {
            const node = cardNode(id);
            if (node) flipFrom.current = { id, rect: node.getBoundingClientRect() };
            flashLead(id, "returned");
          }
          setHoldingLost(false);
          setDrag(null);
        });
        return;
      }

      const run = (): void => {
        latest.current.onMove(id, target.stage, index);
        setDrag(null);
      };
      // The store update waits until the card has landed, so it never stalls the drop animation.
      const settleMs = latest.current.animateDrop ? DROP_MS + 30 : 0;
      pendingCommit.current = { run, timer: window.setTimeout(flushCommit, settleMs) };
    },
    [arrive, endDrag, engine, flushCommit, prepare, reset, seat, setDrag, showLeft],
  );

  const onDragCancel = useCallback(() => reset(true), [reset]);

  /**
   * The overlay's drop. A pointer drop flies into the dashed slot the engine drew (no measuring: the board has
   * not changed) and lands when it arrives (`arrive`); every other drop eases onto the card's own element.
   */
  const dropAnimation = useMemo<DropAnimationFunction>(
    () => (args) => {
      const flight = landing.current;
      if (!flight || flight.landed || flight.releaseOverlay) return dropOnto(args);
      const node = args.dragOverlay.node;
      node.classList.add("is-dropping");
      const animation = node.animate(
        [
          { transform: transformOf(args.transform) },
          { transform: transformOf({ x: flight.delta.x, y: flight.delta.y, scaleX: 1, scaleY: 1 }) },
        ],
        { duration: DROP_MS, easing: DROP_EASING, fill: "forwards" },
      );
      return new Promise<void>((resolve) => {
        flight.releaseOverlay = resolve;
        animation.onfinish = () => arrive(flight);
      });
    },
    [arrive],
  );

  const accessibility = useMemo<DndContextProps["accessibility"]>(() => {
    // dnd-kit names its stand-in; say the card's name.
    const name = (_id: UniqueIdentifier): string =>
      latest.current.describe(carried.current ?? pressed.current ?? "");
    const place = ({ stage, slot, of }: Placement): string =>
      `${STAGE_BY_ID[stage].name}, position ${slot + 1} of ${Math.max(1, of)}`;
    const placement = (target: DragTarget | null): Placement | null =>
      target ? { ...target, of: engine.count(target.stage) + 1 } : null;
    const announcements: Announcements = {
      onDragStart: ({ active }) => {
        const at = placement(origin.current);
        return `Picked up ${name(active.id)}${at ? ` in ${place(at)}` : ""}.`;
      },
      // Spoken when the slot changes, not on every pixel.
      onDragMove: ({ active }) => {
        const at = placement(engine.target());
        const key = at ? `${at.stage}:${at.slot}` : null;
        if (!at || key === announced.current) return undefined;
        announced.current = key;
        return `${name(active.id)} is over ${place(at)}.`;
      },
      onDragOver: () => undefined,
      onDragEnd: ({ active }) =>
        dropped.current ? `${name(active.id)} dropped in ${place(dropped.current)}.` : `${name(active.id)} was put back.`,
      onDragCancel: ({ active }) => `Move cancelled. ${name(active.id)} is back where it was.`,
    };
    return {
      announcements,
      screenReaderInstructions: {
        draggable:
          "Press Enter to open this lead. To move it, press Space, use the arrow keys to change its position or stage, then press Space to drop it or Escape to cancel.",
      },
    };
  }, [engine]);

  return {
    columns: dragColumns ?? options.columns,
    activeId,
    holdingLost,
    dragging: activeId !== null,
    engine,
    proxy,
    cardGrab,
    dropAnimation: options.animateDrop ? dropAnimation : null,
    contextProps: {
      id: BOARD_DND_ID,
      sensors,
      collisionDetection,
      // The engine scrolls the board and its columns (dnd-kit never sees the pointer move).
      autoScroll: false,
      onDragStart,
      onDragEnd,
      onDragCancel,
      accessibility,
    },
  };
}

/**
 * The pipeline board's drag engine — what happens while a card is in the air.
 *
 * Geometry is measured once at pick-up (each column's span and scroll viewport, each card's place) and scroll
 * offsets are followed by listeners, so a pointer move reads nothing from the DOM: it is arithmetic (which
 * column, which slot) and a style write on the overlay. The pointer sensors report moves straight here, so a
 * move renders nothing in React. When the slot changes, the neighbours making room and the dashed slot move
 * by transforms written to the DOM; the column under the card re-renders only when it changes (its
 * highlight, through `subscribe`). At the drop the board renders the final order and the transforms are
 * cleared in the same frame, so nothing jumps. The engine also scrolls the board and the column under the
 * card when the card nears their edges.
 *
 * The DOM contract (BoardColumn): a column is `[data-board-column=<stage>]`; its card list
 * `[data-board-list]` (position: relative, inside the column's scroll viewport) holds the cards
 * `[data-lead-card=<id>]` as direct children and one absolutely placed `[data-board-ghost]`, the dashed slot.
 */
import type { LeadStageId } from "@/types";

export interface DragTarget {
  stage: LeadStageId;
  /** Position among the column's other cards (0 = top). */
  slot: number;
}

export type KeyStep = "up" | "down" | "left" | "right";

export interface Point {
  x: number;
  y: number;
}

/** Where the dragged card is, viewport coordinates. */
interface CardBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface ColumnGeometry {
  stage: LeadStageId;
  section: HTMLElement;
  /** Horizontal span in board-content coordinates (the board's scroll offset added back). */
  left: number;
  right: number;
  list: HTMLElement | null;
  ghost: HTMLElement | null;
  ids: string[];
  nodes: HTMLElement[];
  /** Card tops relative to the list, and heights, as laid out at pick-up. */
  tops: number[];
  heights: number[];
  /** The displacement written to each card now, and the one it should have (written once it is in view). */
  shifts: number[];
  wanted: number[];
  /** Where the dashed slot is drawn now (list coordinates), null while hidden. */
  ghostTop: number | null;
  /** The slot this column was last laid out for (null: none); undefined until it first is. */
  painted: number | null | undefined;
  /** The scroll viewport around the list: its box (viewport coordinates), extent and scroll offset. */
  viewport: HTMLElement | null;
  viewTop: number;
  viewBottom: number;
  viewHeight: number;
  scrollRoom: number;
  scrollTop: number;
  /** The list's top inside the viewport's scrolled content. */
  listOffset: number;
}

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const SHIFT = `transform 200ms ${EASE}`;
const GHOST_FADE = `opacity 150ms ${EASE}`;
const GHOST_MOVE = `${SHIFT}, ${GHOST_FADE}`;
/** A slot only changes once the card is this far past the line between two slots (no flicker on the line). */
const HYSTERESIS = 6;
/** Room above and below the board where a card still counts as over a column. */
const BOARD_SLACK = 48;
/** How long the neighbours glide home after a cancelled drag before their inline styles are dropped. */
const SETTLE_MS = 260;
/**
 * Edge scrolling: the share of a column's height (top and bottom) and of the board's width (sides) where a
 * card scrolls it — small, so a near column can still be aimed at — and the speed at the very edge.
 */
const EDGE_Y = 0.14;
const EDGE_X = 0.1;
const EDGE_SPEED = 24;
/** Cards within this distance of a column's visible part are kept in place; the rest wait, unseen. */
const VIEW_MARGIN = 120;
/** Breathing room kept around a slot the keyboard scrolls into view. */
const REVEAL_MARGIN = 12;

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function translateY(px: number): string {
  return px === 0 ? "" : `translateY(${px}px)`;
}

export interface BoardDragEngine {
  /** Measures the board for a pick-up of `activeId`; returns the card's column and place, if found. */
  begin: (board: HTMLElement, activeId: string) => DragTarget | null;
  /**
   * Pointer and touch moves: the pointer is at `at`, `delta` from where the card was picked up. Moves the
   * overlay, finds the column (the last one holds in a gutter) and the slot, scrolls at the edges.
   */
  pointer: (at: Point, delta: Point) => void;
  /** Shows a target: its column's neighbours make room and the dashed slot moves there. */
  show: (target: DragTarget | null) => void;
  /** Keyboard: steps the target and returns where the card's top-left goes (viewport), or null. */
  step: (direction: KeyStep) => { x: number; y: number } | null;
  /** Re-measures a column whose shape changed mid-drag (Lost unfolding). */
  remeasure: (stage: LeadStageId) => void;
  /**
   * Ends the drag. `animate`: neighbours glide home (cancel); otherwise they snap (the drop re-renders).
   * `keepHighlight`: the target column stays lit until `unlight` (a landing fades it with the saved move).
   */
  release: (animate: boolean, keepHighlight?: boolean) => void;
  /** Turns off a highlight `release` kept. */
  unlight: () => void;
  /**
   * The card was let go over its target and flies into the dashed slot: edge scrolling stops, everything
   * else stays as drawn (the neighbours keep making room, the slot and the column's highlight stay) until
   * the board renders the new order (`settle`, then `release`). Returns how far the overlay travels from
   * where the card was picked up to the slot (its final translate), or null without a target.
   */
  land: () => Point | null;
  /** The dashed slot of the target column (on screen, under the landing card). */
  landingSlot: () => HTMLElement | null;
  /** Where the target column's dashed slot is drawn (its list's coordinates), null without one. */
  slotTop: () => number | null;
  /**
   * The board now renders `stage`'s final order: its cards drop their displacement at once (no glide) and
   * its slot hides — in the same frame as React's change, so nothing moves on screen. `keepSlot`: the dashed
   * slot stays drawn (a card is still flying into it); the dragged card itself is left as it is (unseen).
   */
  settle: (stage: LeadStageId, keepSlot?: boolean) => void;
  target: () => DragTarget | null;
  /** Where a pointer drag's pointer is (viewport coordinates); null for the keyboard, and once it has landed. */
  pointerAt: () => Point | null;
  /** Cards in a column besides the dragged one. */
  count: (stage: LeadStageId) => number;
  /** The column the card is over — a tiny store, so only what shows it re-renders. */
  overStage: () => LeadStageId | null;
  /** For highlighting a destination only when crossing stages. */
  sourceStage: () => LeadStageId | null;
  subscribe: (listener: () => void) => () => void;
}

export function createBoardDragEngine(): BoardDragEngine {
  let board: HTMLElement | null = null;
  let columns: ColumnGeometry[] = [];
  let activeId: string | null = null;
  let source: DragTarget | null = null;
  let activeHeight = 0;
  let gap = 8;
  let reduced = false;
  /** The board: its box, scroll extent and offset (kept by a listener). */
  let boardLeft = 0;
  let boardRight = 0;
  let boardTop = 0;
  let boardBottom = 0;
  let boardRoom = 0;
  let scrollLeft = 0;
  let hovered: LeadStageId | null = null;
  let current: DragTarget | null = null;
  let over: LeadStageId | null = null;
  let settleTimer = 0;
  /** The card where it was picked up (viewport) and its element, and the overlay that follows the pointer. */
  let start: CardBox = { left: 0, top: 0, right: 0, bottom: 0 };
  let lifted: HTMLElement | null = null;
  let overlay: HTMLElement | null = null;
  /** The pointer's latest position and card, and the frame of the edge scroll it may have started. */
  let pointer: { at: Point; card: CardBox } | null = null;
  let edgeFrame = 0;
  /** The frame in which a column the card just entered makes room. */
  let enterFrame = 0;
  /** Every element given inline styles, so they can all be handed back. */
  const touched = new Set<HTMLElement>();
  const listeners = new Set<() => void>();

  // Scroll offsets are followed, never read mid-move (a read after a style write forces a layout).
  const onBoardScroll = (): void => {
    if (board) scrollLeft = board.scrollLeft;
  };
  const onViewportScroll = (event: Event): void => {
    const column = columns.find((each) => each.viewport === event.currentTarget);
    if (!column?.viewport) return;
    column.scrollTop = column.viewport.scrollTop;
    catchUp(column);
  };

  function setOver(next: LeadStageId | null): void {
    if (next === over) return;
    over = next;
    for (const listener of listeners) listener();
  }

  function byStage(stage: LeadStageId): ColumnGeometry | undefined {
    return columns.find((column) => column.stage === stage);
  }

  function measureSpan(column: ColumnGeometry): void {
    const rect = column.section.getBoundingClientRect();
    column.left = rect.left + scrollLeft;
    column.right = rect.right + scrollLeft;
  }

  function measureList(column: ColumnGeometry): void {
    column.viewport?.removeEventListener("scroll", onViewportScroll);
    const list = column.section.querySelector<HTMLElement>("[data-board-list]");
    column.list = list;
    column.ghost = list?.querySelector<HTMLElement>(":scope > [data-board-ghost]") ?? null;
    column.nodes = list ? [...list.querySelectorAll<HTMLElement>(":scope > [data-lead-card]")] : [];
    column.ids = column.nodes.map((node) => node.dataset.leadCard ?? "");
    const top = list?.getBoundingClientRect().top ?? 0;
    column.tops = [];
    column.heights = [];
    for (const node of column.nodes) {
      const rect = node.getBoundingClientRect();
      column.tops.push(rect.top - top);
      column.heights.push(rect.height);
    }
    column.shifts = column.nodes.map(() => 0);
    column.wanted = column.nodes.map(() => 0);
    column.ghostTop = null;
    column.painted = undefined;
    const viewport = list?.closest<HTMLElement>("[data-slot=scroll-area-viewport]") ?? null;
    column.viewport = viewport;
    if (viewport) {
      const view = viewport.getBoundingClientRect();
      column.viewTop = view.top;
      column.viewBottom = view.bottom;
      column.viewHeight = viewport.clientHeight;
      column.scrollRoom = viewport.scrollHeight - viewport.clientHeight;
      column.scrollTop = viewport.scrollTop;
      column.listOffset = top - view.top + viewport.scrollTop;
      viewport.addEventListener("scroll", onViewportScroll, { passive: true });
    }
    if (column.ghost) {
      column.ghost.style.height = `${activeHeight}px`;
      touched.add(column.ghost);
    }
  }

  /** The column's list is mounted and measured (a folded column has none until it unfolds). */
  function ready(column: ColumnGeometry): boolean {
    if (column.list?.isConnected) return true;
    measureList(column);
    return column.list !== null;
  }

  function count(stage: LeadStageId): number {
    const column = byStage(stage);
    if (!column || !ready(column)) return 0;
    return column.ids.reduce((n, id) => (id === activeId ? n : n + 1), 0);
  }

  /** The list's top now (viewport coordinates), from the measured geometry and the followed scroll. */
  function listTop(column: ColumnGeometry): number {
    return column.viewTop + column.listOffset - column.scrollTop;
  }

  /** Where each card and the dashed slot sit with the slot at `slot` (null: no slot in this column). */
  function layout(column: ColumnGeometry, slot: number | null): { shifts: number[]; ghostTop: number | null } {
    const shifts = column.nodes.map(() => 0);
    if (source?.stage !== column.stage && slot === null) return { shifts, ghostTop: null };
    let y = column.tops[0] ?? 0;
    let k = 0;
    let ghostTop: number | null = null;
    for (let i = 0; i < column.nodes.length; i++) {
      if (column.ids[i] === activeId) continue; // stays where it was, invisible
      if (slot === k) {
        ghostTop = y;
        y += activeHeight + gap;
      }
      const shift = Math.round((y - column.tops[i]) * 100) / 100;
      shifts[i] = Math.abs(shift) < 0.5 ? 0 : shift;
      y += column.heights[i] + gap;
      k += 1;
    }
    if (slot !== null && ghostTop === null) ghostTop = y;
    return { shifts, ghostTop };
  }

  /** The slot a card centred at `y` (viewport) takes: past the line halfway between two slots. */
  function slotAt(column: ColumnGeometry, y: number): number {
    if (!ready(column) || !column.list) return 0;
    const local = y - listTop(column);
    const slotNow = current?.stage === column.stage ? current.slot : null;
    let removed = 0;
    let k = 0;
    for (let i = 0; i < column.nodes.length; i++) {
      if (column.ids[i] === activeId) {
        removed = activeHeight + gap;
        continue;
      }
      const line = column.tops[i] - removed + (activeHeight + column.heights[i] + gap) / 2;
      const margin = slotNow === null ? 0 : slotNow <= k ? HYSTERESIS : -HYSTERESIS;
      if (local <= line + margin) break;
      k += 1;
    }
    return k;
  }

  /**
   * Writes a column's card shifts — only for the cards in or near view. Those glide; the ones scrolled out
   * of sight are left alone until the column scrolls them in (`catchUp`): a long column does not restyle,
   * re-layer and repaint a dozen cards nobody sees.
   */
  function place(column: ColumnGeometry, glide: boolean): void {
    const from = column.scrollTop - column.listOffset - VIEW_MARGIN;
    const to = from + column.viewHeight + 2 * VIEW_MARGIN;
    for (let i = 0; i < column.nodes.length; i++) {
      const want = column.wanted[i] ?? 0;
      if (want === column.shifts[i]) continue;
      const top = column.tops[i] + Math.min(column.shifts[i], want);
      const bottom = column.tops[i] + Math.max(column.shifts[i], want) + column.heights[i];
      if (column.viewport && (bottom <= from || top >= to)) continue;
      const node = column.nodes[i];
      node.style.transition = glide ? SHIFT : "none";
      node.style.transform = translateY(want);
      column.shifts[i] = want;
      touched.add(node);
    }
  }

  /** A column scrolled mid-drag: cards coming into view take their place at once. */
  function catchUp(column: ColumnGeometry): void {
    if (column.wanted.some((want, i) => want !== column.shifts[i])) place(column, false);
  }

  function paint(column: ColumnGeometry, slot: number | null, instant: boolean): void {
    if (!ready(column)) return;
    column.painted = slot;
    const next = layout(column, slot);
    column.wanted = next.shifts;
    place(column, !instant && !reduced && column.viewport !== null);
    const ghost = column.ghost;
    if (!ghost || next.ghostTop === column.ghostTop) return;
    if (next.ghostTop === null) {
      ghost.style.transition = instant || reduced ? "none" : GHOST_FADE;
      ghost.style.opacity = "0";
    } else {
      // Appearing: jump to the slot and fade in. Moving within the column: glide with the neighbours.
      ghost.style.transition = instant || reduced ? "none" : column.ghostTop === null ? GHOST_FADE : GHOST_MOVE;
      ghost.style.transform = `translateY(${next.ghostTop}px)`;
      ghost.style.opacity = "1";
    }
    column.ghostTop = next.ghostTop;
  }

  function resetStyles(): void {
    window.clearTimeout(settleTimer);
    for (const node of touched) {
      node.style.transition = "";
      node.style.transform = "";
      node.style.opacity = "";
      node.style.height = "";
    }
    touched.clear();
  }

  function clear(animate: boolean): void {
    if (!animate || reduced) {
      resetStyles();
      return;
    }
    window.clearTimeout(settleTimer);
    for (const column of columns) {
      for (let i = 0; i < column.nodes.length; i++) {
        if (column.shifts[i] === 0) continue;
        column.nodes[i].style.transition = SHIFT;
        column.nodes[i].style.transform = "";
      }
      if (column.ghost && column.ghostTop !== null) {
        column.ghost.style.transition = GHOST_FADE;
        column.ghost.style.opacity = "0";
      }
    }
    settleTimer = window.setTimeout(resetStyles, SETTLE_MS);
  }

  /** The column at a point (viewport coordinates); in a gutter, or off the board, the last one holds. */
  function columnAt(x: number, y: number): LeadStageId | null {
    if (columns.length === 0) return null;
    if (y < boardTop - BOARD_SLACK || y > boardBottom + BOARD_SLACK) return hovered;
    const bx = x + scrollLeft;
    const first = columns[0];
    const last = columns[columns.length - 1];
    if (bx < first.right) hovered = first.stage;
    else if (bx >= last.left) hovered = last.stage;
    else hovered = columns.find((column) => bx >= column.left && bx < column.right)?.stage ?? hovered;
    return hovered;
  }

  /** The pointer's card: its column and slot, shown. */
  function track(): void {
    if (!pointer) return;
    const stage = columnAt(pointer.at.x, pointer.at.y);
    const column = stage ? byStage(stage) : undefined;
    if (!column) return;
    const slot = slotAt(column, (pointer.card.top + pointer.card.bottom) / 2);
    if (current?.stage !== column.stage || current.slot !== slot) engine.show({ stage: column.stage, slot });
  }

  /** An edge scroll's speed (px per frame, negative = back) for a card spanning near..far of a from..to range. */
  function speedAt(near: number, far: number, from: number, to: number, zone: number, back: boolean, ahead: boolean): number {
    if (zone <= 0) return 0;
    if (back && near < from + zone) return -EDGE_SPEED * Math.min(1, (from + zone - near) / zone);
    if (ahead && far > to - zone) return EDGE_SPEED * Math.min(1, (far - to + zone) / zone);
    return 0;
  }

  /** The column under the card, scrolled when the card nears its top or bottom. */
  function columnSpeed(): number {
    const column = hovered ? byStage(hovered) : undefined;
    if (!pointer || !column?.viewport || !column.list?.isConnected) return 0;
    const { top, bottom } = pointer.card;
    const zone = (column.viewBottom - column.viewTop) * EDGE_Y;
    return speedAt(top, bottom, column.viewTop, column.viewBottom, zone, column.scrollTop > 0, column.scrollTop < column.scrollRoom - 1);
  }

  /** The board, scrolled sideways when the card nears its left or right edge. */
  function boardSpeed(): number {
    if (!pointer) return 0;
    const { left, right } = pointer.card;
    const zone = (boardRight - boardLeft) * EDGE_X;
    return speedAt(left, right, boardLeft, boardRight, zone, scrollLeft > 0, scrollLeft < boardRoom - 1);
  }

  function edgeScroll(): void {
    edgeFrame = 0;
    if (!pointer || !board) return;
    const sideways = boardSpeed();
    const down = columnSpeed();
    if (!sideways && !down) return;
    if (sideways) {
      board.scrollLeft += sideways;
      scrollLeft = board.scrollLeft;
    }
    const column = hovered ? byStage(hovered) : undefined;
    if (down && column?.viewport) {
      column.viewport.scrollTop += down;
      column.scrollTop = column.viewport.scrollTop;
      catchUp(column);
    }
    track();
    edgeFrame = requestAnimationFrame(edgeScroll);
  }

  function stopEdgeScroll(): void {
    cancelAnimationFrame(edgeFrame);
    edgeFrame = 0;
    pointer = null;
  }

  /** The slot a column is laid out for; a column never laid out has none (the source column is, at pick-up). */
  function drawnSlot(column: ColumnGeometry): number | null | undefined {
    return column.painted === undefined && column.stage !== source?.stage ? null : column.painted;
  }

  /** The frame after a column change: the column the card entered makes room (if it is still there). */
  function catchUpTarget(): void {
    enterFrame = 0;
    for (const column of columns) {
      const slot = current?.stage === column.stage ? current.slot : null;
      if (slot !== drawnSlot(column)) paint(column, slot, false);
    }
  }

  /** Keyboard: brings a target's slot into its column's view (at once, so the card can be placed on it). */
  function reveal(target: DragTarget): void {
    const column = byStage(target.stage);
    if (!column || !ready(column) || !column.viewport) return;
    const { ghostTop } = layout(column, target.slot);
    if (ghostTop === null) return;
    const top = listTop(column) + ghostTop;
    const bottom = top + activeHeight;
    let by = 0;
    if (top < column.viewTop + REVEAL_MARGIN) by = top - column.viewTop - REVEAL_MARGIN;
    else if (bottom > column.viewBottom - REVEAL_MARGIN) by = bottom - column.viewBottom + REVEAL_MARGIN;
    if (by === 0) return;
    column.viewport.scrollTop += by;
    column.scrollTop = column.viewport.scrollTop;
    catchUp(column);
  }

  /** Where the dragged card's top-left sits at a target (viewport coordinates). */
  function pointOf(target: DragTarget): { x: number; y: number } | null {
    const column = byStage(target.stage);
    if (!column) return null;
    if (!ready(column) || !column.list) {
      const section = column.section.getBoundingClientRect();
      return { x: section.left, y: section.top + 44 };
    }
    const { ghostTop } = layout(column, target.slot);
    return { x: column.left - scrollLeft + 8, y: listTop(column) + (ghostTop ?? 0) };
  }

  function detach(): void {
    board?.removeEventListener("scroll", onBoardScroll);
    for (const column of columns) column.viewport?.removeEventListener("scroll", onViewportScroll);
  }

  const engine: BoardDragEngine = {
    begin(element, id) {
      resetStyles();
      stopEdgeScroll();
      cancelAnimationFrame(enterFrame);
      enterFrame = 0;
      detach();
      board = element;
      activeId = id;
      current = null;
      overlay = null;
      reduced = prefersReducedMotion();
      scrollLeft = element.scrollLeft;
      const rect = element.getBoundingClientRect();
      boardLeft = rect.left;
      boardRight = rect.right;
      boardTop = rect.top;
      boardBottom = rect.bottom;
      boardRoom = element.scrollWidth - element.clientWidth;
      element.addEventListener("scroll", onBoardScroll, { passive: true });
      lifted = element.querySelector<HTMLElement>(`[data-lead-card="${CSS.escape(id)}"]`);
      const box = lifted?.getBoundingClientRect();
      start = box ? { left: box.left, top: box.top, right: box.right, bottom: box.bottom } : start;
      activeHeight = box?.height ?? 0;
      columns = [...element.querySelectorAll<HTMLElement>("[data-board-column]")].map((section) => {
        const column: ColumnGeometry = {
          stage: section.dataset.boardColumn as LeadStageId,
          section,
          left: 0,
          right: 0,
          list: null,
          ghost: null,
          ids: [],
          nodes: [],
          tops: [],
          heights: [],
          shifts: [],
          wanted: [],
          ghostTop: null,
          painted: undefined,
          viewport: null,
          viewTop: 0,
          viewBottom: 0,
          viewHeight: 0,
          scrollRoom: 0,
          scrollTop: 0,
          listOffset: 0,
        };
        measureSpan(column);
        measureList(column);
        return column;
      });
      const firstList = columns.find((column) => column.list)?.list;
      gap = firstList ? Number.parseFloat(getComputedStyle(firstList).rowGap) || 8 : 8;
      const home = columns.find((column) => column.ids.includes(id));
      source = home ? { stage: home.stage, slot: home.ids.indexOf(id) } : null;
      hovered = source?.stage ?? null;
      return source;
    },

    pointer(at, delta) {
      if (!board) return;
      pointer = {
        at,
        card: {
          left: start.left + delta.x,
          top: start.top + delta.y,
          right: start.right + delta.x,
          bottom: start.bottom + delta.y,
        },
      };
      // The overlay dnd-kit rendered at the pick-up place follows the pointer from here (dnd-kit's own
      // position for it never changes during a pointer drag, so React never writes over this).
      if (!overlay?.isConnected) {
        overlay = document.querySelector<HTMLElement>("[data-testid=lead-card-overlay]")?.parentElement ?? null;
      }
      if (overlay) overlay.style.transform = `translate3d(${delta.x}px, ${delta.y}px, 0) scaleX(1) scaleY(1)`;
      track();
      if (!edgeFrame && (boardSpeed() !== 0 || columnSpeed() !== 0)) edgeFrame = requestAnimationFrame(edgeScroll);
    },

    show(target) {
      // The first frame of a drag draws the slot where the card was, without motion, and the card itself
      // goes unseen (it keeps its place and keyboard focus) — the overlay is what moves.
      const instant = current === null;
      if (instant && lifted) {
        lifted.style.opacity = "0";
        touched.add(lifted);
      }
      // Changing column, the column left behind closes up now and the new one opens on the next frame:
      // each frame then carries half the restyle and repaint.
      const entering = !instant && target && target.stage !== current?.stage ? target.stage : null;
      current = target;
      for (const column of columns) {
        if (column.stage === entering) continue;
        const slot = target?.stage === column.stage ? target.slot : null;
        if (slot !== drawnSlot(column)) paint(column, slot, instant);
      }
      // (A pointer event and the animation frames it schedules run in the same frame: wait one more.)
      if (entering && !enterFrame) {
        enterFrame = requestAnimationFrame(() => {
          enterFrame = requestAnimationFrame(catchUpTarget);
        });
      }
      if (target) hovered = target.stage;
      setOver(target?.stage ?? null);
    },

    step(direction) {
      if (!current) return null;
      const index = columns.findIndex((column) => column.stage === current?.stage);
      if (index === -1) return null;
      let next: DragTarget | null = null;
      if (direction === "up" || direction === "down") {
        const slot = current.slot + (direction === "down" ? 1 : -1);
        if (slot >= 0 && slot <= count(current.stage)) next = { stage: current.stage, slot };
      } else {
        const neighbour = columns[index + (direction === "right" ? 1 : -1)];
        if (neighbour) next = { stage: neighbour.stage, slot: Math.min(current.slot, count(neighbour.stage)) };
      }
      if (!next) return null;
      reveal(next);
      const point = pointOf(next);
      engine.show(next);
      return point;
    },

    remeasure(stage) {
      const column = byStage(stage);
      if (!column) return;
      for (const each of columns) measureSpan(each);
      // Its cards were mounted since pick-up: lay the column out again from scratch.
      for (const node of column.nodes) {
        node.style.transition = "none";
        node.style.transform = "";
      }
      const slot = current?.stage === stage ? current.slot : null;
      measureList(column);
      if (column.ghost) column.ghost.style.opacity = "0";
      paint(column, slot, true);
    },

    release(animate, keepHighlight = false) {
      stopEdgeScroll();
      cancelAnimationFrame(enterFrame);
      enterFrame = 0;
      clear(animate);
      detach();
      board = null;
      overlay = null;
      lifted = null;
      columns = [];
      activeId = null;
      source = null;
      hovered = null;
      current = null;
      if (!keepHighlight) setOver(null);
    },

    unlight() {
      if (!board) setOver(null);
    },

    land() {
      stopEdgeScroll();
      cancelAnimationFrame(enterFrame);
      enterFrame = 0;
      const point = current ? pointOf(current) : null;
      return point ? { x: point.x - start.left, y: point.y - start.top } : null;
    },

    landingSlot: () => (current ? (byStage(current.stage)?.ghost ?? null) : null),

    slotTop: () => (current ? (byStage(current.stage)?.ghostTop ?? null) : null),

    settle(stage, keepSlot = false) {
      const column = byStage(stage);
      if (!column) return;
      for (const node of keepSlot ? column.nodes : [...column.nodes, column.ghost]) {
        if (!node || !touched.has(node) || (keepSlot && node === lifted)) continue;
        node.style.transition = "";
        node.style.transform = "";
        node.style.opacity = "";
        node.style.height = "";
        touched.delete(node);
      }
      column.shifts = column.nodes.map(() => 0);
      column.wanted = column.nodes.map(() => 0);
      if (!keepSlot) column.ghostTop = null;
    },

    target: () => current,
    pointerAt: () => pointer?.at ?? null,
    count,
    overStage: () => over,
    sourceStage: () => source?.stage ?? null,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  return engine;
}

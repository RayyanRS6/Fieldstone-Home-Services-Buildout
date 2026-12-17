/**
 * The jobs board while a card is in the air, between dnd-kit's pick-up and drop. The pointer sensors hand
 * their moves straight here instead of to dnd-kit's state (whose re-render on every move re-renders and
 * walks the whole board in React): the overlay follows with one style write, the column under the pointer
 * comes from column spans measured at pick-up, and React hears about it only when that column changes.
 * It also scrolls the board sideways (phones) and the page up and down near the edges.
 */
import type { JobStatus } from "@/types";

export interface Point {
  x: number;
  y: number;
}

interface Span {
  status: JobStatus;
  left: number;
  right: number;
}

/** Edge scrolling: the share of the viewport (page) and of the board's width (sideways) that scrolls it. */
const EDGE_Y = 0.1;
const EDGE_X = 0.12;
const EDGE_SPEED = 20;

export interface JobsDrag {
  /** Measures the board's columns for a pick-up. */
  begin: (board: HTMLElement) => void;
  /** Pointer and touch moves: the pointer is at `at`, `delta` from where the card was picked up. */
  pointer: (at: Point, delta: Point) => void;
  /** The column the pointer is over (null before the first move). */
  column: () => JobStatus | null;
  /** Where the pointer is (viewport coordinates); null before the first move and once released. */
  pointerAt: () => Point | null;
  release: () => void;
}

export function createJobsDrag(onColumn: (status: JobStatus) => void): JobsDrag {
  let board: HTMLElement | null = null;
  let spans: Span[] = [];
  let scrollLeft = 0;
  let boardLeft = 0;
  let boardRight = 0;
  let boardRoom = 0;
  let hovered: JobStatus | null = null;
  let overlay: HTMLElement | null = null;
  let last: { at: Point; delta: Point } | null = null;
  let frame = 0;

  const onScroll = (): void => {
    if (board) scrollLeft = board.scrollLeft;
  };

  function columnAt(x: number): JobStatus | null {
    if (spans.length === 0) return hovered;
    const bx = x + scrollLeft;
    const first = spans[0];
    const lastSpan = spans[spans.length - 1];
    // Off either end the end column holds; in a gutter the last column does.
    if (bx < first.right) return first.status;
    if (bx >= lastSpan.left) return lastSpan.status;
    return spans.find((span) => bx >= span.left && bx < span.right)?.status ?? hovered;
  }

  function speed(near: number, far: number, from: number, to: number, zone: number, back: boolean, ahead: boolean): number {
    if (zone <= 0) return 0;
    if (back && near < from + zone) return -EDGE_SPEED * Math.min(1, (from + zone - near) / zone);
    if (ahead && far > to - zone) return EDGE_SPEED * Math.min(1, (far - to + zone) / zone);
    return 0;
  }

  function speeds(): { x: number; y: number } {
    if (!last) return { x: 0, y: 0 };
    const { x, y } = last.at;
    const height = window.innerHeight;
    const pageRoom = document.documentElement.scrollHeight - height;
    return {
      x: speed(x, x, boardLeft, boardRight, (boardRight - boardLeft) * EDGE_X, scrollLeft > 0, scrollLeft < boardRoom - 1),
      y: speed(y, y, 0, height, height * EDGE_Y, window.scrollY > 0, window.scrollY < pageRoom - 1),
    };
  }

  function track(): void {
    if (!last) return;
    const status = columnAt(last.at.x);
    if (status && status !== hovered) {
      hovered = status;
      onColumn(status);
    }
  }

  function edgeScroll(): void {
    frame = 0;
    const { x, y } = speeds();
    if (!board || (!x && !y)) return;
    if (x) {
      board.scrollLeft += x;
      scrollLeft = board.scrollLeft;
    }
    if (y) window.scrollBy(0, y);
    track();
    frame = requestAnimationFrame(edgeScroll);
  }

  return {
    begin(element) {
      board?.removeEventListener("scroll", onScroll);
      board = element;
      scrollLeft = element.scrollLeft;
      const rect = element.getBoundingClientRect();
      boardLeft = rect.left;
      boardRight = rect.right;
      boardRoom = element.scrollWidth - element.clientWidth;
      spans = [...element.querySelectorAll<HTMLElement>("[data-testid=board-column]")].map((section) => {
        const box = section.getBoundingClientRect();
        return { status: section.dataset.status as JobStatus, left: box.left + scrollLeft, right: box.right + scrollLeft };
      });
      element.addEventListener("scroll", onScroll, { passive: true });
      hovered = null;
      overlay = null;
      last = null;
    },

    pointer(at, delta) {
      if (!board) return;
      last = { at, delta };
      // Read before writing (a read after a style write would force a layout).
      const scroll = frame ? null : speeds();
      // The overlay dnd-kit rendered at the pick-up place follows the pointer from here (dnd-kit's own
      // position for it never changes during a pointer drag, so React never writes over this).
      if (!overlay?.isConnected) {
        overlay = document.querySelector<HTMLElement>("[data-testid=job-card-overlay]")?.parentElement ?? null;
      }
      if (overlay) overlay.style.transform = `translate3d(${delta.x}px, ${delta.y}px, 0) scaleX(1) scaleY(1)`;
      track();
      if (scroll && (scroll.x || scroll.y)) frame = requestAnimationFrame(edgeScroll);
    },

    column: () => hovered,

    pointerAt: () => last?.at ?? null,

    release() {
      cancelAnimationFrame(frame);
      frame = 0;
      board?.removeEventListener("scroll", onScroll);
      board = null;
      spans = [];
      overlay = null;
      last = null;
      hovered = null;
    },
  };
}

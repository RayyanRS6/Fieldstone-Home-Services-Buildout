/**
 * Focus and scroll behaviour of the estimator's screens: the heading that
 * takes focus when a screen opens, the screen's top coming back into view,
 * arrow keys across option cards.
 */
import { type KeyboardEvent, type RefObject, useEffect, useRef } from "react";
import { useEstimatorContext } from "./estimator-context";

/** The nearest ancestor that scrolls (the phone frame's screen, a builder panel), else none — the page. */
function scrollParent(element: HTMLElement): HTMLElement | null {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) return node;
  }
  return null;
}

/**
 * Brings a screen's top into view when the customer had scrolled past it
 * (picking an option low on a phone). Only the nearest scroller moves: the
 * page on the public site, the preview's own scroller in the builder — the
 * builder's window never jumps.
 */
function revealTop(element: HTMLElement, embedded: boolean): void {
  const scroller = scrollParent(element);
  if (!scroller && embedded) return;
  // scroll-margin-top leaves room for the company's sticky header on the full page.
  const margin = Number.parseFloat(getComputedStyle(element).scrollMarginTop) || 0;
  const viewTop = scroller ? scroller.getBoundingClientRect().top : 0;
  const offset = element.getBoundingClientRect().top - viewTop - margin;
  if (offset >= -1) return;
  const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  (scroller ?? window).scrollBy({ top: offset, behavior });
}

/**
 * Scrolls a screen's top back into view whenever the customer moves (`nav`
 * changes). `nav` 0 is the first render — nothing moves then.
 */
export function useRevealOnMove(nav: number): RefObject<HTMLDivElement | null> {
  const { embedded } = useEstimatorContext();
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (nav !== 0 && rootRef.current) revealTop(rootRef.current, embedded);
  }, [nav, embedded]);
  return rootRef;
}

/**
 * Moves focus to a screen's heading when it opens after a move, so screen
 * readers announce the new question. Not on the first render.
 */
export function useFocusHeading(nav: number): RefObject<HTMLHeadingElement | null> {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (nav !== 0) headingRef.current?.focus({ preventScroll: true });
  }, [nav]);
  return headingRef;
}

const OPTION_KEYS = new Set(["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft", "Home", "End"]);

/**
 * Arrow keys move focus between the option cards of a group (Home / End jump
 * to the ends); Space and Enter pick, like any button.
 */
export function handleOptionKeys(event: KeyboardEvent<HTMLElement>): void {
  if (!OPTION_KEYS.has(event.key)) return;
  const cards = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("[data-option-card]")];
  const index = cards.findIndex((card) => card === document.activeElement);
  if (index === -1) return;
  event.preventDefault();
  const last = cards.length - 1;
  const next =
    event.key === "Home"
      ? 0
      : event.key === "End"
        ? last
        : event.key === "ArrowDown" || event.key === "ArrowRight"
          ? Math.min(last, index + 1)
          : Math.max(0, index - 1);
  cards[next]?.focus();
}

import { type RefObject, useEffect, useRef } from "react";

/**
 * On a phone a page's tab strip scrolls sideways: keep the open tab (`data-tab="<value>"`) in the middle of it, also
 * when it was opened from a link. `strip` is the scroller, its first child the tab list. The tab is there at once on
 * load and glides over afterwards (unless reduced motion). Only the strip scrolls — `scrollIntoView` would also move
 * the page when a tab is opened from content further down. Runs after paint, so reading the boxes costs no extra layout.
 */
export function useTabInView(strip: RefObject<HTMLElement | null>, tab: string): void {
  const mounted = useRef(false);
  useEffect(() => {
    const node = strip.current;
    const list = node?.firstElementChild;
    if (!node || !(list instanceof HTMLElement)) return;
    // The list width the last centering saw.
    let centeredAt = -1;
    const center = (behavior: ScrollBehavior): void => {
      centeredAt = list.offsetWidth;
      const active = list.querySelector<HTMLElement>(`[data-tab="${tab}"]`);
      if (!active || node.scrollWidth <= node.clientWidth) return;
      const stripBox = node.getBoundingClientRect();
      const tabBox = active.getBoundingClientRect();
      node.scrollBy({ left: tabBox.left - stripBox.left - (stripBox.width - tabBox.width) / 2, behavior });
    };
    const first = !mounted.current;
    mounted.current = true;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    center(first || reduce ? "instant" : "smooth");
    // The labels can still widen after the first paint (the web font swaps in): keep the open tab where it was put.
    const observer = new ResizeObserver(() => {
      if (list.offsetWidth !== centeredAt) center("instant");
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [strip, tab]);
}

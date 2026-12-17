import { type RefObject, useLayoutEffect, useRef } from "react";

/**
 * Keeps the selected item of a sideways-scrolling strip (tabs, chips) in view
 * on phones — a deep link to the last tab would otherwise open with it hidden
 * past the edge. Scrolls only the strip, never the page, and measures again
 * once the web fonts are in (they widen the labels).
 *
 * `scroller` finds the scrolling element inside the ref'd wrapper when a kit
 * component owns it (e.g. "[data-slot=filter-chips]"); by default the wrapper scrolls.
 *
 * @example
 * const strip = useRevealSelected<HTMLDivElement>(tab, "[data-active]");
 * <div ref={strip} className="overflow-x-auto">…</div>
 */
export function useRevealSelected<T extends HTMLElement>(
  selected: string,
  item: string,
  scroller?: string,
): RefObject<T | null> {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const reveal = (): void => {
      const wrapper = ref.current;
      const strip = (scroller ? wrapper?.querySelector<HTMLElement>(scroller) : wrapper) ?? null;
      const target = strip?.querySelector<HTMLElement>(item);
      if (!strip || !target) return;
      const bounds = strip.getBoundingClientRect();
      const box = target.getBoundingClientRect();
      const margin = 16;
      if (box.right > bounds.right) strip.scrollLeft += box.right - bounds.right + margin;
      else if (box.left < bounds.left) strip.scrollLeft -= bounds.left - box.left + margin;
    };
    reveal();
    let active = true;
    void document.fonts.ready.then(() => {
      if (active) reveal();
    });
    return () => {
      active = false;
    };
  }, [selected, item, scroller]);
  return ref;
}

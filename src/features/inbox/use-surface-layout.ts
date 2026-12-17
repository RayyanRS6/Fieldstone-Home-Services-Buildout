import { type RefCallback, useLayoutEffect, useState } from "react";

/**
 * single  one pane at a time: the list, or a thread with a back button (phones)
 * split   list + thread; customer details open in a sheet
 * full    list + thread + customer details column
 */
export type InboxLayout = "single" | "split" | "full";

/** Two panes need a readable thread beside a 288px list. */
const SPLIT_MIN = 640;
/** Three panes keep the thread ≥ ~440px between a 320px list and a 320px details column. */
const FULL_MIN = 1080;

function layoutFor(width: number): InboxLayout {
  if (width < SPLIT_MIN) return "single";
  return width < FULL_MIN ? "split" : "full";
}

/**
 * The inbox sizes its panes by the room it actually has — not the viewport —
 * because the sidebar beside it is 17rem open, an icon rail closed, or gone.
 * Undefined until measured (before the first paint).
 */
export function useSurfaceLayout(): { ref: RefCallback<HTMLDivElement>; layout: InboxLayout | undefined } {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const [layout, setLayout] = useState<InboxLayout>();

  useLayoutEffect(() => {
    if (!element) return;
    setLayout(layoutFor(element.getBoundingClientRect().width));
    const observer = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (entry) setLayout(layoutFor(entry.contentRect.width));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);

  return { ref: setElement, layout };
}

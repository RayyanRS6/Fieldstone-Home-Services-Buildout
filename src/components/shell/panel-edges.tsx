/**
 * The document scrolls, but from md up the content panel should always read as
 * an inset card with its 0.5rem margin and rounded corners. These pieces paint
 * the canvas into the margin and outside the corners at the top (under the
 * sticky bar) and at the bottom (on the window's edge), so content scrolling
 * past never shows a square edge. Decorative; hidden on phones.
 *
 * Each corner is transparent inside the panel's radius and canvas outside it
 * (a radial gradient centred where the corner's arc is centred).
 */
import type { ReactElement } from "react";

const CORNER = "absolute size-(--radius-xl)";

/** Child of the sticky top bar: the margin above it and its two top corners. */
export function PanelTopEdge(): ReactElement {
  return (
    <span aria-hidden="true" className="pointer-events-none max-md:hidden">
      <span className="absolute inset-x-0 bottom-full h-2 bg-sidebar" />
      <span
        className={`${CORNER} top-0 left-0 bg-[radial-gradient(circle_at_100%_100%,transparent_calc(var(--radius-xl)-0.5px),var(--sidebar)_var(--radius-xl))]`}
      />
      <span
        className={`${CORNER} top-0 right-0 bg-[radial-gradient(circle_at_0%_100%,transparent_calc(var(--radius-xl)-0.5px),var(--sidebar)_var(--radius-xl))]`}
      />
    </span>
  );
}

/** Last child of the panel: sticks 0.5rem above the window's bottom edge until the panel's real end arrives. */
export function PanelBottomEdge(): ReactElement {
  return (
    <span aria-hidden="true" className="pointer-events-none sticky bottom-2 z-20 block h-0 max-md:hidden print:hidden">
      <span className="absolute inset-x-0 top-0 h-2 bg-sidebar" />
      <span
        className={`${CORNER} bottom-0 left-0 bg-[radial-gradient(circle_at_100%_0%,transparent_calc(var(--radius-xl)-0.5px),var(--sidebar)_var(--radius-xl))]`}
      />
      <span
        className={`${CORNER} right-0 bottom-0 bg-[radial-gradient(circle_at_0%_0%,transparent_calc(var(--radius-xl)-0.5px),var(--sidebar)_var(--radius-xl))]`}
      />
    </span>
  );
}

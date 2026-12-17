import { useEffect, useState } from "react";

/** How long a just-booked appointment stays ringed. */
const HIGHLIGHT_MS = 2600;
/** Scroll once the booking sheet has closed and handed focus back, or focus would scroll the page back up. */
const SCROLL_DELAY_MS = 320;

/**
 * The appointment just booked: ringed for a moment, and scrolled into view in
 * whichever view shows it (board block, week chip or agenda row all carry
 * `data-appointment-id`).
 */
export function useHighlight(): [string | undefined, (appointmentId: string) => void] {
  const [highlightId, setHighlightId] = useState<string>();

  useEffect(() => {
    if (!highlightId) return;
    const scroll = window.setTimeout(() => {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      document
        .querySelector(`[data-appointment-id="${CSS.escape(highlightId)}"]`)
        ?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center", inline: "center" });
    }, SCROLL_DELAY_MS);
    const clear = window.setTimeout(() => setHighlightId(undefined), HIGHLIGHT_MS);
    return () => {
      window.clearTimeout(scroll);
      window.clearTimeout(clear);
    };
  }, [highlightId]);

  return [highlightId, setHighlightId];
}

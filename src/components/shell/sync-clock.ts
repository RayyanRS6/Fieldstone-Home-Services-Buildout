/**
 * Small timing hooks for the top bar tools: a clock that keeps relative times
 * ("2m ago") current, and a hold that keeps a fast state visible long enough to read.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";

/** Re-renders the caller every `intervalMs` so relative times stay current. Returns the time of the last tick. */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

/**
 * True while `active` is, and for at least `minMs` after it turned on — so a
 * sync that settles in 400 ms still reads as "Syncing…" instead of flickering.
 */
export function useHold(active: boolean, minMs: number): boolean {
  const [held, setHeld] = useState(false);
  const since = useRef(0);
  // Layout effect: the hold starts before the browser paints the "inactive" frame.
  useLayoutEffect(() => {
    if (active) {
      since.current = performance.now();
      return;
    }
    const remaining = minMs - (performance.now() - since.current);
    if (remaining <= 0) {
      setHeld(false);
      return;
    }
    setHeld(true);
    const id = window.setTimeout(() => setHeld(false), remaining);
    return () => window.clearTimeout(id);
  }, [active, minMs]);
  return active || held;
}

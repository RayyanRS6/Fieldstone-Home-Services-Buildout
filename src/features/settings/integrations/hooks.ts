/**
 * Small hooks for the integration center: timers that die with the
 * component, the simulated connection checks, "new row" highlights and the
 * in-page nav's scroll spy.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { sampleLatency } from "./selectors";

/** `schedule(fn, ms)` — a timeout that is cleared if the component unmounts first. */
export function useTimers(): (callback: () => void, ms: number) => void {
  const timers = useRef(new Set<number>());
  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const id of pending) window.clearTimeout(id);
      pending.clear();
    };
  }, []);
  return useCallback((callback: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.current.delete(id);
      callback();
    }, ms);
    timers.current.add(id);
  }, []);
}

export type CheckRunState = "idle" | "running" | "passed";

export interface CheckRun {
  state: CheckRunState;
  /** How many checks have ticked; while running, the one at this index is in progress. */
  done: number;
  /** The simulated round trip, once every check passed. */
  latencyMs: number | undefined;
  start: () => void;
  reset: () => void;
}

/** A simulated sequence of `count` connection checks that tick one by one (~0.4–0.65 s each). */
export function useCheckRun(count: number, avgLatencyMs: number): CheckRun {
  const [state, setState] = useState<CheckRunState>("idle");
  const [done, setDone] = useState(0);
  const [latencyMs, setLatencyMs] = useState<number>();
  const schedule = useTimers();
  // A newer start() or a reset() makes the ticks of an older run no-ops.
  const run = useRef(0);

  const start = useCallback(() => {
    run.current += 1;
    const id = run.current;
    setState("running");
    setDone(0);
    setLatencyMs(undefined);
    let at = 0;
    for (let index = 1; index <= count; index += 1) {
      at += 420 + Math.round(Math.random() * 240);
      schedule(() => {
        if (run.current !== id) return;
        setDone(index);
        if (index === count) {
          setState("passed");
          setLatencyMs(sampleLatency(avgLatencyMs));
        }
      }, at);
    }
  }, [count, avgLatencyMs, schedule]);

  const reset = useCallback(() => {
    run.current += 1;
    setState("idle");
    setDone(0);
    setLatencyMs(undefined);
  }, []);

  return { state, done, latencyMs, start, reset };
}

/**
 * Ids that appeared after the first render, for `holdMs` — so rows that arrive
 * while the screen is open can flash once. The first render's ids are never fresh.
 */
export function useFreshIds(ids: readonly string[], holdMs = 2400): ReadonlySet<string> {
  const seen = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(() => new Set());
  const schedule = useTimers();

  useEffect(() => {
    if (seen.current === null) {
      seen.current = new Set(ids);
      return;
    }
    const known = seen.current;
    const added = ids.filter((id) => !known.has(id));
    if (added.length === 0) return;
    for (const id of added) known.add(id);
    setFresh((current) => new Set([...current, ...added]));
    schedule(() => {
      setFresh((current) => {
        const next = new Set(current);
        for (const id of added) next.delete(id);
        return next;
      });
    }, holdMs);
  }, [ids, holdMs, schedule]);

  return fresh;
}

/**
 * Where a section lands when jumped to — its resolved scroll margin, which
 * already counts the sticky top bar and the section strip.
 */
function landingLine(element: HTMLElement | null): number {
  const parsed = element ? Number.parseFloat(getComputedStyle(element).scrollMarginTop) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : 80;
}

/**
 * The section the reader is in: the last one whose top has passed a line a
 * little under where sections land (the last section once the page bottoms out).
 */
export function useActiveSection(ids: readonly string[]): [string, (id: string) => void] {
  const [active, setActive] = useState<string>(ids[0] ?? "");
  // While a nav click scrolls smoothly, the spy holds the clicked section instead of flickering through the others.
  const pinnedUntil = useRef(0);

  useEffect(() => {
    let frame = 0;
    const measure = (): void => {
      frame = 0;
      if (performance.now() < pinnedUntil.current) return;
      // A section counts as current once its top passes about a third of the way down the screen.
      const line = Math.max(landingLine(document.getElementById(ids[0] ?? "")) + 24, window.innerHeight * 0.36);
      let current = ids[0] ?? "";
      for (const id of ids) {
        const element = document.getElementById(id);
        if (element && element.getBoundingClientRect().top <= line) current = id;
      }
      const bottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      if (bottom) current = ids[ids.length - 1] ?? current;
      setActive(current);
    };
    const onScroll = (): void => {
      if (!frame) frame = window.requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [ids]);

  const jumpTo = useCallback((id: string) => {
    const element = document.getElementById(id);
    if (!element) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    pinnedUntil.current = performance.now() + (reduce ? 0 : 700);
    setActive(id);
    element.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, []);

  return [active, jumpTo];
}

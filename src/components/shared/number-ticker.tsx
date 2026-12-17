import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useEffect } from "react";
import { number } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface NumberTickerProps {
  value: number;
  /** Formats every frame, e.g. `money` or `(n) => percent(n, 1)`. Defaults to a whole number. */
  format?: (n: number) => string;
  /** Seconds (default 0.6). */
  duration?: number;
  className?: string;
}

const EASE_OUT_QUINT: [number, number, number, number] = [0.22, 1, 0.36, 1];

/**
 * A number that rolls from its previous value to the new one — KPI values, the
 * running price in the customer estimator. Tabular figures, and the final value
 * reserves its width up front so nothing around it shifts while it counts.
 *
 * @example
 * <NumberTicker value={total} format={money} className="text-3xl font-semibold tracking-tight" />
 */
export function NumberTicker({
  value,
  format = number,
  duration = 0.6,
  className,
}: NumberTickerProps): React.ReactElement {
  const reduceMotion = useReducedMotion();
  const current = useMotionValue(value);
  const text = useTransform(current, (latest) => format(latest));

  useEffect(() => {
    if (reduceMotion) {
      current.set(value);
      return undefined;
    }
    const controls = animate(current, value, { duration, ease: EASE_OUT_QUINT });
    return () => controls.stop();
  }, [current, value, duration, reduceMotion]);

  const final = format(value);

  return (
    // `relative` anchors the absolutely positioned sr-only copy: unanchored, it escapes scroll containers and widens phone pages.
    <span className={cn("nums relative inline-grid", className)} data-slot="number-ticker">
      {/* Sizer: holds the final width while the digits roll in the same grid cell. */}
      <span aria-hidden className="invisible col-start-1 row-start-1">
        {final}
      </span>
      <motion.span aria-hidden className="col-start-1 row-start-1">
        {text}
      </motion.span>
      <span className="sr-only select-none">{final}</span>
    </span>
  );
}

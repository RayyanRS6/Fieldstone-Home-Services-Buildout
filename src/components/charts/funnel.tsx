import { ArrowDownIcon } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { number } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface FunnelStep {
  label: string;
  value: number;
  /** Short muted note under the value, e.g. "avg 2.1 days". */
  hint?: string;
}

export interface FunnelProps {
  /** Steps in order, e.g. Leads → Site visits → Estimates → Won. */
  steps: readonly FunnelStep[];
  format?: (value: number) => string;
  /** Any CSS colour (default: the brand chart colour). */
  color?: string;
  className?: string;
}

/* Container width at which the steps go side by side — roughly 9rem per step, so
   longer funnels wait for a wider card. Written out in full for Tailwind. */
function layoutClasses(stepCount: number): { wide: string; narrow: string } {
  if (stepCount <= 3) return { narrow: "@md:hidden", wide: "@md:block" };
  if (stepCount === 4) return { narrow: "@xl:hidden", wide: "@xl:block" };
  if (stepCount === 5) return { narrow: "@3xl:hidden", wide: "@3xl:block" };
  if (stepCount === 6) return { narrow: "@4xl:hidden", wide: "@4xl:block" };
  return { narrow: "@5xl:hidden", wide: "@5xl:block" };
}

/** Share of the band's height kept clear above the tallest step. */
const HEADROOM = 6;
/** How far (in % of a column) the slope between two steps reaches into each of them. */
const SLOPE = 30;

function conversion(from: number, to: number): string {
  if (from <= 0) return "—";
  const ratio = to / from;
  if (ratio > 0 && ratio < 0.01) return "<1%";
  return `${Math.round(ratio * 100)}%`;
}

/** Top edge of the funnel band: a plateau per step, eased into the next one. */
function bandPath(levels: number[]): string {
  let path = `M0 ${levels[0]}`;
  levels.forEach((level, index) => {
    const end = (index + 1) * 100;
    if (index === levels.length - 1) {
      path += ` H${end}`;
      return;
    }
    const next = levels[index + 1];
    path += ` H${end - SLOPE} C${end} ${level} ${end} ${next} ${end + SLOPE} ${next}`;
  });
  return path;
}

/**
 * Conversion funnel. Each step shows its value and a proportional bar, with the
 * step-to-step conversion rate between steps. On a wide card the steps sit side
 * by side over one continuous band; on a narrow one they stack.
 *
 * @example
 * <Funnel
 *   steps={[
 *     { label: "Leads", value: 248 },
 *     { label: "Site visits", value: 156 },
 *     { label: "Estimates", value: 98 },
 *     { label: "Won", value: 41, hint: "$312K booked" },
 *   ]}
 * />
 */
export function Funnel({
  steps,
  format = number,
  color = "var(--chart-1)",
  className,
}: FunnelProps): React.ReactElement {
  const gradientId = `funnel-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  // Drives the band's one-time wipe-in. State rather than `@starting-style`: this
  // layout is toggled by a container query, and anything that re-evaluates the
  // query (a full-page capture, for one) would replay a starting-style entrance.
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setRevealed(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  if (steps.length === 0) {
    return (
      <p className={cn("py-6 text-center text-muted-foreground text-sm", className)} data-slot="funnel">
        No data yet
      </p>
    );
  }

  const peak = Math.max(0, ...steps.map((step) => step.value));
  const ratios = steps.map((step) => (peak > 0 ? Math.max(0, step.value) / peak : 0));
  // SVG y of each plateau; even an empty step keeps a sliver so the band never vanishes.
  const levels = ratios.map((ratio) => 100 - Math.max(0.035, ratio) * (100 - HEADROOM));
  const line = bandPath(levels);
  const columns = { gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` };
  const layout = layoutClasses(steps.length);

  return (
    <div className={cn("@container w-full min-w-0", className)} data-slot="funnel">
      {/* Wide: columns over one band */}
      <div className={cn("hidden", layout.wide)}>
        <div className="grid" style={columns}>
          {steps.map((step, index) => (
            <div className={cn("min-w-0 pr-4 pb-5", index > 0 && "border-l pl-4")} key={step.label}>
              {/* Same label style as a StatCard: each step reads as a stat. */}
              <div className="truncate font-medium text-[13px] text-muted-foreground leading-5">{step.label}</div>
              <div className="nums mt-1 truncate font-semibold text-2xl tracking-tight">{format(step.value)}</div>
              {step.hint && <div className="mt-0.5 truncate text-muted-foreground text-xs">{step.hint}</div>}
            </div>
          ))}
        </div>
        <div className="relative h-24">
          {/* The band wipes in once by growing this clip box. */}
          <div
            className={cn(
              "absolute inset-y-0 left-0 overflow-hidden transition-[width] duration-700 ease-(--ease-out-quint) motion-reduce:transition-none",
              revealed ? "w-full" : "w-0",
            )}
          >
            <svg
              aria-hidden
              className="block h-full w-[100cqw] max-w-none"
              preserveAspectRatio="none"
              viewBox={`0 0 ${steps.length * 100} 100`}
            >
              <defs>
                <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.26} />
                  <stop offset="100%" stopColor={color} stopOpacity={0.03} />
                </linearGradient>
              </defs>
              <path d={`${line} V100 H0 Z`} fill={`url(#${gradientId})`} />
              <path
                d={line}
                fill="none"
                stroke={color}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.75}
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </div>
          <div className="absolute inset-0 grid" style={columns}>
            {steps.map((step, index) => (
              <div className={cn("relative", index > 0 && "border-l")} key={step.label}>
                {index > 0 && (
                  // Each rate sits on the slope it describes, halfway between the two steps.
                  <span
                    className="nums absolute left-0 -translate-x-1/2 -translate-y-1/2 rounded-full border bg-card px-2 py-0.5 font-medium text-xs shadow-xs/5"
                    style={{ top: `${(levels[index - 1] + levels[index]) / 2}%` }}
                  >
                    {conversion(steps[index - 1].value, step.value)}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Narrow: stacked rows */}
      <ol className={cn("grid", layout.narrow)}>
        {steps.map((step, index) => (
          <li key={step.label}>
            {index > 0 && (
              <div className="flex items-center gap-1.5 py-2.5 text-muted-foreground text-xs">
                <ArrowDownIcon aria-hidden className="size-3.5 opacity-70" />
                <span className="nums font-medium text-foreground">
                  {conversion(steps[index - 1].value, step.value)}
                </span>
                <span className="truncate">of {steps[index - 1].label.toLowerCase()}</span>
              </div>
            )}
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate text-sm">
                {step.label}
                {step.hint && <span className="ml-2 text-muted-foreground text-xs">{step.hint}</span>}
              </span>
              <span className="nums shrink-0 font-semibold text-sm">{format(step.value)}</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full w-(--step-width) rounded-full transition-[width] duration-700 ease-(--ease-out-quint) motion-reduce:transition-none starting:w-0"
                style={
                  {
                    "--step-width": `${step.value > 0 ? Math.max(2, ratios[index] * 100) : 0}%`,
                    backgroundColor: color,
                    transitionDelay: `${index * 60}ms`,
                  } as React.CSSProperties
                }
              />
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

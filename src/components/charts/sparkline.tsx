import { useId } from "react";
import { cn } from "@/lib/utils";

export interface SparklineProps {
  /** Values in order (oldest first). Empty and flat series are fine. */
  data: readonly number[];
  /** Fixed width in px. Omit to fill the parent's width. */
  width?: number;
  /** Height in px (default 32). */
  height?: number;
  /** Any CSS colour (default: the brand chart colour). */
  color?: string;
  /** Soft gradient fill under the line. */
  fill?: boolean;
  /** Line thickness in px (default 1.5). */
  strokeWidth?: number;
  className?: string;
}

type Point = readonly [x: number, y: number];

/** Tangent at an inner point that keeps the curve from overshooting (Steffen's monotone method). */
function innerSlope(previous: Point, current: Point, next: Point): number {
  const h0 = current[0] - previous[0];
  const h1 = next[0] - current[0];
  const s0 = (current[1] - previous[1]) / h0;
  const s1 = (next[1] - current[1]) / h1;
  const p = (s0 * h1 + s1 * h0) / (h0 + h1);
  return (Math.sign(s0) + Math.sign(s1)) * Math.min(Math.abs(s0), Math.abs(s1), 0.5 * Math.abs(p)) || 0;
}

/** Smooth path through the points — the same "monotone" curve the big charts use. */
function monotonePath(points: Point[]): string {
  const last = points.length - 1;
  if (last < 2) return points.map(([x, y], index) => `${index === 0 ? "M" : "L"}${x} ${y}`).join(" ");

  const slopes = points.map((point, index) =>
    index === 0 || index === last ? 0 : innerSlope(points[index - 1], point, points[index + 1]),
  );
  const chord = (from: Point, to: Point): number => (to[1] - from[1]) / (to[0] - from[0]);
  slopes[0] = (3 * chord(points[0], points[1]) - slopes[1]) / 2;
  slopes[last] = (3 * chord(points[last - 1], points[last]) - slopes[last - 1]) / 2;

  let path = `M${points[0][0]} ${points[0][1]}`;
  for (let index = 1; index <= last; index += 1) {
    const [x0, y0] = points[index - 1];
    const [x1, y1] = points[index];
    const dx = (x1 - x0) / 3;
    path += ` C${x0 + dx} ${y0 + dx * slopes[index - 1]} ${x1 - dx} ${y1 - dx * slopes[index]} ${x1} ${y1}`;
  }
  return path;
}

/**
 * Tiny trend line for stat tiles and table cells, with an end dot and an
 * optional soft fill. Pure SVG; fills its parent's width unless `width` is set.
 *
 * @example
 * <Sparkline data={daily.map((d) => d.revenue)} fill />
 * <Sparkline data={[4, 6, 5, 9, 7, 11]} width={72} height={24} color="var(--success)" />
 */
export function Sparkline({
  data,
  width,
  height = 32,
  color = "var(--chart-1)",
  fill = false,
  strokeWidth = 1.5,
  className,
}: SparklineProps): React.ReactElement {
  const gradientId = `spark-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  const values = data.filter((value) => Number.isFinite(value));
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  // The plot is a 100 × 100 box stretched to the element, so points are percentages.
  const points: Point[] = values.map((value, index) => [
    values.length === 1 ? 100 : (index / (values.length - 1)) * 100,
    span > 0 ? 100 - ((value - min) / span) * 100 : 50,
  ]);
  // One value still deserves a line: run it flat across the tile.
  const line = points.length === 1 ? `M0 ${points[0][1]} H100` : monotonePath(points);
  const end = points[points.length - 1];

  return (
    <span
      aria-hidden
      className={cn("relative block shrink-0", className)}
      data-slot="sparkline"
      style={{ height, width: width ?? "100%" }}
    >
      {/* Inset so the stroke and the end dot have room to overhang the plot. */}
      <span className="absolute inset-[3px] animate-fade-in">
        <svg className="block size-full overflow-visible" preserveAspectRatio="none" viewBox="0 0 100 100">
          {end ? (
            <>
              {fill && (
                <>
                  <defs>
                    <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor={color} stopOpacity={0.22} />
                      <stop offset="100%" stopColor={color} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <path d={`${line} V100 H0 Z`} fill={`url(#${gradientId})`} />
                </>
              )}
              <path
                d={line}
                fill="none"
                stroke={color}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={strokeWidth}
                vectorEffect="non-scaling-stroke"
              />
            </>
          ) : (
            <path
              d="M0 50 H100"
              fill="none"
              stroke="var(--faint)"
              strokeDasharray="2 4"
              strokeLinecap="round"
              strokeWidth={strokeWidth}
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
        {end && (
          <span
            className="absolute right-0 size-[5px] translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card"
            style={{ backgroundColor: color, top: `${end[1]}%` }}
          />
        )}
      </span>
    </span>
  );
}

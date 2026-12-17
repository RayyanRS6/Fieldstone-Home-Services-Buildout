import { cn } from "@/lib/utils";

export interface ProgressRingProps {
  /** 0–100. Values outside the range are clamped. */
  value: number;
  /** Diameter in px (default 56). */
  size?: number;
  /** Ring thickness in px (default 5). */
  strokeWidth?: number;
  /** Any CSS colour for the progress arc (default: the brand chart colour). */
  color?: string;
  /** Classes for the track circle, e.g. "stroke-border". */
  trackClassName?: string;
  /** Centred content, e.g. "72%" or an icon. */
  children?: React.ReactNode;
  className?: string;
}

/**
 * Circular progress with a rounded cap and centred content. Pure SVG; the arc
 * eases to its value on mount and whenever the value changes.
 *
 * @example
 * <ProgressRing value={72}>72%</ProgressRing>
 * <ProgressRing value={job.progress} size={40} strokeWidth={4} color="var(--success)" />
 */
export function ProgressRing({
  value,
  size = 56,
  strokeWidth = 5,
  color = "var(--chart-1)",
  trackClassName,
  children,
  className,
}: ProgressRingProps): React.ReactElement {
  const progress = Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));
  const center = size / 2;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  return (
    <div
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={Math.round(progress)}
      className={cn("relative inline-flex shrink-0 items-center justify-center", className)}
      data-slot="progress-ring"
      role="progressbar"
      style={{ height: size, width: size }}
    >
      <svg aria-hidden className="absolute inset-0 -rotate-90" height={size} viewBox={`0 0 ${size} ${size}`} width={size}>
        <circle
          className={cn("stroke-foreground/8", trackClassName)}
          cx={center}
          cy={center}
          fill="none"
          r={radius}
          strokeWidth={strokeWidth}
        />
        {/* A round cap draws a dot even at zero length, so an empty ring has no arc at all. */}
        {progress > 0 && (
          <circle
            className="transition-[stroke-dashoffset] duration-700 ease-(--ease-out-quint) [stroke-dashoffset:var(--ring-offset)] motion-reduce:transition-none starting:[stroke-dashoffset:var(--ring-length)]"
            cx={center}
            cy={center}
            fill="none"
            r={radius}
            stroke={color}
            strokeDasharray={circumference}
            strokeLinecap="round"
            strokeWidth={strokeWidth}
            style={
              {
                "--ring-length": circumference,
                "--ring-offset": circumference * (1 - progress / 100),
              } as React.CSSProperties
            }
          />
        )}
      </svg>
      {children != null && (
        <span
          className="nums relative font-semibold leading-none"
          style={{ fontSize: Math.max(10, Math.round(size * 0.24)) }}
        >
          {children}
        </span>
      )}
    </div>
  );
}

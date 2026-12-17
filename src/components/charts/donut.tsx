import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { Pie, PieChart, Sector } from "recharts";
import type { PieSectorDataItem, PieSectorShapeProps } from "recharts";
import {
  ChartEmpty,
  ChartFrame,
  SERIES_ANIMATION,
  useChartAnimation,
} from "@/components/charts/chart-frame";
import { number } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface DonutDatum {
  label: string;
  value: number;
  /** Any CSS colour — `var(--chart-1…5)` or a module tone's `color`. */
  color: string;
}

export interface DonutProps {
  data: readonly DonutDatum[];
  /** Ring diameter in px (default 200). */
  height?: number;
  /** Small caption under the centre value, e.g. "Revenue". */
  centerLabel?: string;
  /** Centre value. Defaults to the formatted total. */
  centerValue?: string;
  format?: (value: number) => string;
  /** Where the value + share rows go. "right" stacks under the ring on narrow cards. */
  legend?: "right" | "bottom" | "none";
  className?: string;
}

const NO_MARGIN = { bottom: 0, left: 0, right: 0, top: 0 } as const;

/** Index of the hovered slice, shared with the sectors without touching Pie's props. */
const ActiveSliceContext = createContext<number | null>(null);

function DonutSector({
  cx,
  cy,
  innerRadius,
  outerRadius,
  startAngle,
  endAngle,
  cornerRadius,
  fill,
  index,
}: PieSectorShapeProps): React.ReactElement {
  const active = useContext(ActiveSliceContext);
  return (
    <Sector
      className="transition-opacity duration-200"
      cornerRadius={cornerRadius}
      cx={cx}
      cy={cy}
      endAngle={endAngle}
      fill={fill}
      innerRadius={innerRadius}
      opacity={active !== null && active !== index ? 0.32 : 1}
      outerRadius={outerRadius}
      startAngle={startAngle}
    />
  );
}

// Module-level so the Pie's `shape` prop keeps one identity for the life of the page.
function renderSector(props: PieSectorShapeProps): React.ReactElement {
  return <DonutSector {...props} />;
}

function share(value: number, total: number): string {
  const ratio = total > 0 ? value / total : 0;
  if (ratio > 0 && ratio < 0.01) return "<1%";
  return `${Math.round(ratio * 100)}%`;
}

/**
 * Thin ring with small gaps and rounded segment ends, the total in the middle
 * and a legend that lists each slice's value and share. Hovering a slice (or
 * its legend row) puts that slice in the centre and quiets the others.
 *
 * @example
 * <Donut
 *   centerLabel="Revenue"
 *   format={moneyCompact}
 *   data={[
 *     { label: "HVAC", value: 48200, color: "var(--module-hvac)" },
 *     { label: "Plumbing", value: 31400, color: "var(--module-plumbing)" },
 *   ]}
 * />
 */
export function Donut({
  data,
  height = 200,
  centerLabel,
  centerValue,
  format = number,
  legend = "right",
  className,
}: DonutProps): React.ReactElement {
  const [active, setActive] = useState<number | null>(null);

  const slices = useMemo(
    () => data.map((item) => ({ fill: item.color, name: item.label, value: Math.max(0, item.value) })),
    [data],
  );
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);

  if (total <= 0) return <ChartEmpty className={className} height={height} />;

  const focus = active === null ? undefined : data[active];

  return (
    <div className={cn("@container w-full min-w-0", className)} data-slot="donut">
      <div
        className={cn(
          "flex flex-col items-center gap-x-8 gap-y-5",
          legend === "right" && "@sm:flex-row",
        )}
      >
        <div className="relative max-w-full shrink-0" style={{ width: height }}>
          <ActiveSliceContext value={active}>
            <ChartFrame height={height}>
              <DonutRing onActiveChange={setActive} slices={slices} />
            </ChartFrame>
          </ActiveSliceContext>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-[19%] text-center">
            <span
              className={cn(
                "nums max-w-full truncate font-semibold tracking-tight",
                height >= 220 ? "text-2xl" : height >= 150 ? "text-xl" : "text-base",
              )}
            >
              {focus ? format(focus.value) : (centerValue ?? format(total))}
            </span>
            {(focus || centerLabel) && (
              // Share first: a long label truncates, the number never does.
              <span className="max-w-full truncate text-muted-foreground text-xs">
                {focus ? `${share(Math.max(0, focus.value), total)} · ${focus.label}` : centerLabel}
              </span>
            )}
          </div>
        </div>

        {legend !== "none" && (
          // One column pinned to the container: the longest row never widens the legend past its card.
          <ul className="grid w-full min-w-0 flex-1 grid-cols-1 gap-2 text-sm">
            {data.map((item, index) => (
              <li
                className={cn(
                  "flex items-start gap-2 transition-opacity duration-200",
                  active !== null && active !== index && "opacity-45",
                )}
                key={item.label}
                onMouseEnter={() => setActive(index)}
                onMouseLeave={() => setActive(null)}
              >
                <span
                  aria-hidden
                  className="mt-1.5 size-2 shrink-0 rounded-[3px]"
                  style={{ backgroundColor: item.color }}
                />
                {/* A long name wraps to a second line in a narrow card rather than losing its end. */}
                <span className="line-clamp-2 min-w-0 flex-1 text-pretty" title={item.label}>
                  {item.label}
                </span>
                <span className="nums font-medium">{format(item.value)}</span>
                <span className="nums w-9 shrink-0 text-right text-muted-foreground text-xs leading-5">
                  {share(Math.max(0, item.value), total)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function DonutRing({
  slices,
  onActiveChange,
}: {
  slices: { fill: string; name: string; value: number }[];
  onActiveChange: (index: number | null) => void;
}): React.ReactElement {
  const animation = useChartAnimation();
  const handleEnter = useCallback(
    (_: PieSectorDataItem, index: number) => onActiveChange(index),
    [onActiveChange],
  );
  const handleLeave = useCallback(() => onActiveChange(null), [onActiveChange]);

  return (
    // The legend carries the numbers for assistive tech; the ring is not a keyboard stop.
    <PieChart accessibilityLayer={false} margin={NO_MARGIN}>
      <Pie
        {...SERIES_ANIMATION}
        cornerRadius={99}
        data={slices}
        dataKey="value"
        endAngle={-270}
        innerRadius="82%"
        isAnimationActive={animation}
        minAngle={5}
        nameKey="name"
        onMouseEnter={handleEnter}
        onMouseLeave={handleLeave}
        outerRadius="100%"
        paddingAngle={2.5}
        rootTabIndex={-1}
        shape={renderSector}
        startAngle={90}
        stroke="none"
      />
    </PieChart>
  );
}

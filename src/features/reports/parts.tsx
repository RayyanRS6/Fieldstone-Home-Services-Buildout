/** Small pieces every report tab shares. */
import { MoveRightIcon, TrendingDownIcon, TrendingUpIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { cn } from "@/lib/utils";
import type { InsightTrend } from "./metrics/insights";

/** Charts stay at least this tall on every screen. */
export const CHART_HEIGHT = 240;

/** The tab grid: one column on phones, two from md, twelve from xl. */
export const TAB_GRID = "grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12";

/** Entrance stagger for the first cards of a tab, in reading order. */
export function enter(index: number): string {
  return cn("animate-enter", ["[--i:0]", "[--i:1]", "[--i:2]", "[--i:3]", "[--i:4]", "[--i:5]", "[--i:6]", "[--i:7]"][Math.min(index, 7)]);
}

export interface ViewOption<V extends string> {
  value: V;
  label: ReactNode;
}

/** A card header's view switch — the dashboard's segmented control. */
export function ViewSwitch<V extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: V;
  onChange: (value: V) => void;
  options: readonly ViewOption<V>[];
  label: string;
}): ReactElement {
  return (
    <SegmentedControl aria-label={label} role="group" size="sm">
      {options.map((option) => (
        <SegmentedControlItem
          aria-pressed={option.value === value}
          data-pressed={option.value === value ? "" : undefined}
          key={option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}

/** Legend on the left, a muted note (the month in progress, a total) on the right. */
export function LegendRow({ children, aside }: { children: ReactNode; aside?: ReactNode }): ReactElement {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
      {children}
      {aside && <span className="nums text-muted-foreground text-xs">{aside}</span>}
    </div>
  );
}

export function Footnote({ children, className }: { children: ReactNode; className?: string }): ReactElement {
  return <p className={cn("text-pretty text-muted-foreground text-xs", className)}>{children}</p>;
}

/** A key number inside a card: label over value, an optional note under it. */
export function Figure({
  label,
  value,
  note,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  note?: ReactNode;
  className?: string;
}): ReactElement {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <span className="truncate text-muted-foreground text-xs">{label}</span>
      <span className="nums font-semibold text-foreground text-xl leading-7 tracking-tight">{value}</span>
      {note && <span className="text-pretty text-muted-foreground text-xs leading-4">{note}</span>}
    </div>
  );
}

/** A thin share bar for table cells. */
export function Meter({ value, color, className }: { value: number; color?: string; className?: string }): ReactElement {
  const width = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <span aria-hidden="true" className={cn("block h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted", className)}>
      <span
        className="block h-full rounded-full bg-(--meter) opacity-80"
        style={{ width: `${width}%`, "--meter": color ?? "var(--chart-1)" } as React.CSSProperties}
      />
    </span>
  );
}

const TREND_ICON = { up: TrendingUpIcon, down: TrendingDownIcon, steady: MoveRightIcon } as const;
const TREND_LABEL = { up: "Up", down: "Down", steady: "Steady" } as const;

/** A small round trend icon; colour says whether the move is good news. */
export function TrendBadge({
  trend,
  tone,
}: {
  trend: InsightTrend;
  tone: "positive" | "negative" | "neutral";
}): ReactElement {
  const Icon = TREND_ICON[trend];
  return (
    <span
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-lg",
        tone === "positive" && "bg-success/8 text-success-foreground dark:bg-success/16",
        tone === "negative" && "bg-destructive/8 text-destructive-foreground dark:bg-destructive/16",
        tone === "neutral" && "bg-muted text-muted-foreground",
      )}
    >
      <Icon aria-hidden="true" className="size-4" />
      <span className="sr-only">{TREND_LABEL[trend]}</span>
    </span>
  );
}

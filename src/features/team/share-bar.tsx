import type { ReactElement } from "react";
import { Meter, MeterIndicator, MeterTrack } from "@/components/ui/meter";
import { cn } from "@/lib/utils";
import { shareLabel } from "./lib/labels";

/**
 * A slim meter for a 0–1 share (utilization, close rate) — the same quiet
 * neutral bar as the dashboard's team card. Reads "—" at zero.
 * `inline` drops the label (a table column names it) and puts the value beside the bar.
 */
export function ShareBar({
  label,
  value,
  inline = false,
  className,
}: {
  label: string;
  /** 0–1 */
  value: number;
  inline?: boolean;
  className?: string;
}): ReactElement {
  const clamped = Math.min(1, Math.max(0, value));
  const track = (
    <MeterTrack className={cn("h-1.5 rounded-full bg-muted", inline && "min-w-0 flex-1")}>
      <MeterIndicator className="rounded-full bg-(--chart-2) opacity-70" />
    </MeterTrack>
  );
  return (
    <Meter
      aria-label={label}
      className={cn(inline ? "flex-row items-center gap-2" : "gap-1.5", className)}
      max={100}
      value={Math.round(clamped * 100)}
    >
      {inline ? (
        <>
          {track}
          <span className="nums w-8 shrink-0 text-end text-muted-foreground text-xs">{shareLabel(value)}</span>
        </>
      ) : (
        <>
          <span className="flex items-center justify-between gap-3 text-xs leading-4">
            <span className="text-muted-foreground">{label}</span>
            <span className="nums font-medium text-foreground">{shareLabel(value)}</span>
          </span>
          {track}
        </>
      )}
    </Meter>
  );
}

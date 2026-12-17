import type { CSSProperties, ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { AppointmentStatusBadge } from "@/components/shared/status-badge";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { APPOINTMENT_TYPE } from "@/data/labels";
import { countsTowardDay } from "@/features/field/lib/appointments";
import { time, timeRange } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Appointment } from "@/types";
import { TYPE_COLOR } from "./appointment-tones";

const HOUR = 3_600_000;

/** The stretch of today a timeline draws, on whole hours. */
export interface TimelineRange {
  start: number;
  end: number;
}

export function rangeHours(range: TimelineRange): number[] {
  const hours: number[] = [];
  for (let at = range.start; at <= range.end; at += HOUR) hours.push(at);
  return hours;
}

/** Where a moment sits along the range, 0–100. */
export function rangePosition(range: TimelineRange, at: number): number {
  const ratio = (at - range.start) / Math.max(1, range.end - range.start);
  return Math.min(100, Math.max(0, ratio * 100));
}

export function isWithin(range: TimelineRange, at: number): boolean {
  return at > range.start && at < range.end;
}

/** A faint line on every hour, drawn as one repeating background. */
function hourGrid(range: TimelineRange): CSSProperties {
  const hours = Math.max(1, Math.round((range.end - range.start) / HOUR));
  return {
    backgroundImage: "linear-gradient(to right, color-mix(in srgb, var(--border) 80%, transparent) 1px, transparent 1px)",
    backgroundSize: `${100 / hours}% 100%`,
  };
}

/**
 * One person's day as blocks along business hours — tinted by kind of stop,
 * finished ones faded, the brand now-line where the day stands. Each block
 * opens the appointment.
 */
export function DayTimeline({
  stops,
  range,
  now,
  label,
  customerName,
  className,
}: {
  stops: readonly Appointment[];
  range: TimelineRange;
  now: number;
  /** Names the group for screen readers, e.g. "Luis Ortega's stops today". */
  label: string;
  customerName: (customerId: string) => string | undefined;
  className?: string;
}): ReactElement {
  const shown = stops.filter(countsTowardDay);
  return (
    <div
      aria-label={label}
      className={cn("relative h-9 min-w-0 rounded-lg bg-muted/40 dark:bg-muted/24", className)}
      role="group"
      style={hourGrid(range)}
    >
      {shown.map((stop) => (
        <TimelineBlock customer={customerName(stop.customerId)} key={stop.id} range={range} stop={stop} />
      ))}
      {isWithin(range, now) && (
        // Under the blocks (opaque, at z-1), like the Schedule's now-line: it never strikes through a label.
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-y-1 z-0 w-0.5 -translate-x-1/2 rounded-full bg-brand"
          style={{ left: `${rangePosition(range, now)}%` }}
        />
      )}
      {shown.length === 0 && (
        <span className="absolute inset-0 flex items-center px-3 text-muted-foreground text-xs">Nothing booked</span>
      )}
    </div>
  );
}

function TimelineBlock({
  stop,
  range,
  customer,
}: {
  stop: Appointment;
  range: TimelineRange;
  customer: string | undefined;
}): ReactElement {
  const left = rangePosition(range, Date.parse(stop.start));
  const width = Math.max(0, rangePosition(range, Date.parse(stop.end)) - left);
  const done = stop.status === "completed";
  const live = stop.status === "in_progress" || stop.status === "en_route";
  const missed = stop.status === "no_show";

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Link
            aria-label={`${stop.title}, ${timeRange(stop.start, stop.end)}`}
            className={cn(
              // Opaque (a card base under the tint), so the now-line passes under it.
              "group/block @container absolute inset-y-1 z-[1] flex min-w-1.5 items-center overflow-hidden rounded-[5px] border-(--block) border-s-2 bg-card px-1.5 outline-none transition-opacity duration-150 ease-(--ease-out-quint) focus-visible:z-20 focus-visible:ring-2 focus-visible:ring-ring",
              missed && "border border-dashed",
              done && "opacity-60 hover:opacity-100",
            )}
            style={{ "--block": TYPE_COLOR[stop.type], left: `${left}%`, width: `${width}%` } as CSSProperties}
            to={paths.app.appointment(stop.id)}
          />
        }
      >
        {!missed && (
          <span
            aria-hidden="true"
            className={cn(
              "absolute inset-0 transition-colors duration-150 ease-(--ease-out-quint)",
              live
                ? "bg-(--block)/32 group-hover/block:bg-(--block)/40 dark:bg-(--block)/40"
                : "bg-(--block)/16 group-hover/block:bg-(--block)/28 dark:bg-(--block)/24 dark:group-hover/block:bg-(--block)/36",
            )}
          />
        )}
        <span className="relative hidden truncate font-medium text-[11px] text-foreground leading-none @[4.5rem]:block">
          {stop.title}
        </span>
      </TooltipTrigger>
      <TooltipPopup className="max-w-64">
        <span className="flex flex-col gap-1 py-0.5">
          <span className="font-medium">{stop.title}</span>
          <span className="nums text-muted-foreground">
            {APPOINTMENT_TYPE[stop.type].label} · {time(stop.start)} – {time(stop.end)}
          </span>
          {customer && <span className="text-muted-foreground">{customer}</span>}
          <span>
            <AppointmentStatusBadge size="sm" status={stop.status} />
          </span>
        </span>
      </TooltipPopup>
    </Tooltip>
  );
}

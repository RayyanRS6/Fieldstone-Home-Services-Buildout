import { CheckIcon, MinusIcon, XIcon } from "lucide-react";
import { type CSSProperties, Fragment, type ReactElement } from "react";
import { Link } from "react-router";
import { AppointmentStatusBadge } from "@/components/shared/status-badge";
import { type DaySummary, isHandledStop, isOpenStop, stopPath } from "@/features/field/lib/appointments";
import { duration, plural, time } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useLookups } from "@/store";
import type { Appointment, AppointmentStatus } from "@/types";

/* ── progress ──────────────────────────────────────────────────────────── */

/**
 * "3 of 7 stops done" over one segment per stop: done stops filled, the stop
 * in hand in the brand colour, the rest empty.
 */
export function DayProgress({
  stops,
  summary,
  currentId,
}: {
  stops: readonly Appointment[];
  summary: DaySummary;
  currentId: string | undefined;
}): ReactElement {
  const counted = stops.filter((stop) => stop.status !== "cancelled");
  const label = `${summary.done} of ${plural(summary.total, "stop")} done`;

  return (
    <div className="flex flex-col gap-2.5 px-1">
      <div className="flex items-baseline justify-between gap-3">
        <p className="nums text-[15px] leading-6">
          <span className="font-semibold">
            {summary.done} of {summary.total}
          </span>{" "}
          <span className="text-muted-foreground">{summary.total === 1 ? "stop" : "stops"} done</span>
        </p>
        {/* Once the day is done the count says it all (the header and the done card say it too). */}
        {summary.finishAt && (
          <p className="nums shrink-0 text-[13px] text-muted-foreground">Done around {time(summary.finishAt)}</p>
        )}
      </div>
      <div
        aria-label={label}
        aria-valuemax={summary.total}
        aria-valuemin={0}
        aria-valuenow={summary.done}
        className="flex h-1.5 gap-1"
        role="progressbar"
      >
        {counted.map((stop) => (
          <span
            className={cn(
              "h-full min-w-0 flex-1 rounded-full transition-colors duration-200 ease-(--ease-out-quint)",
              isHandledStop(stop) ? "bg-foreground/80" : stop.id === currentId ? "bg-brand" : "bg-input",
            )}
            key={stop.id}
          />
        ))}
      </div>
    </div>
  );
}

/* ── timeline ──────────────────────────────────────────────────────────── */

/*
 * Columns: time (4.5rem) · node (1.25rem) · details. The rail runs through
 * the node column, so its x is the row's start padding + the time column +
 * the gap + half a node.
 */
const RAIL = "pointer-events-none absolute left-[6.375rem] w-px -translate-x-1/2 bg-border";
const ROW_GRID = "flex gap-3 px-2";

/**
 * Statuses worth a badge on the rail. "Scheduled" is every stop's resting
 * state and finished stops carry a check, so neither repeats it in words.
 */
const BADGED: ReadonlySet<AppointmentStatus> = new Set(["confirmed", "en_route", "in_progress", "cancelled", "no_show"]);

function StopNode({ stop, current }: { stop: Appointment; current: boolean }): ReactElement {
  const box = "relative z-10 flex size-5 shrink-0 items-center justify-center";
  if (stop.status === "completed" || stop.status === "no_show" || stop.status === "cancelled") {
    const Icon = stop.status === "completed" ? CheckIcon : stop.status === "no_show" ? MinusIcon : XIcon;
    return (
      <span className={box}>
        <span className="flex size-5 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Icon aria-hidden="true" className="size-3" strokeWidth={3} />
        </span>
      </span>
    );
  }
  return (
    <span className={box}>
      {current ? (
        <span className="size-3 rounded-full bg-brand ring-4 ring-brand/16" />
      ) : (
        <span className="size-3 rounded-full border-2 border-muted-foreground/40 bg-background" />
      )}
    </span>
  );
}

function TimelineRow({ stop, current, index }: { stop: Appointment; current: boolean; index: number }): ReactElement {
  const lookups = useLookups();
  const customer = lookups.customer(stop.customerId);
  const closed = !isOpenStop(stop);
  const minutes = (new Date(stop.end).getTime() - new Date(stop.start).getTime()) / 60_000;

  return (
    <li className="group/item relative animate-enter" style={{ "--i": Math.min(index, 8) } as CSSProperties}>
      <span
        aria-hidden="true"
        className={cn(RAIL, "top-0 bottom-0 group-first/item:top-[1.375rem] group-last/item:bottom-[calc(100%-1.375rem)]")}
      />
      <Link
        aria-current={current ? "step" : undefined}
        className={cn(
          ROW_GRID,
          "items-start rounded-xl py-3 outline-none transition-[background-color,scale] duration-150 ease-(--ease-out-quint) hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.99] active:bg-accent/60",
          current && "bg-muted/72 hover:bg-muted dark:bg-muted/48",
        )}
        to={stopPath(stop)}
      >
        <span className="w-[4.5rem] shrink-0 text-right">
          <span className={cn("nums block font-medium text-[15px] leading-5", closed && "text-muted-foreground")}>
            {time(stop.start)}
          </span>
          <span className="nums block text-[13px] text-muted-foreground leading-5">{duration(minutes)}</span>
        </span>
        <StopNode current={current} stop={stop} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span
            className={cn(
              // Balanced, so a two-line title never leaves "of 2" alone on the second line.
              "line-clamp-2 text-balance font-medium text-[15px] leading-5",
              closed && "text-muted-foreground",
              stop.status === "cancelled" && "line-through decoration-muted-foreground/48",
            )}
          >
            {/* A no-break space keeps an em dash at the end of the first line, never at the start of the second. */}
            {stop.title.replaceAll(" — ", " — ")}
          </span>
          <span className="truncate text-[13px] text-muted-foreground leading-5">
            {customer ? `${customer.name} · ` : ""}
            {stop.address.line1}
          </span>
          {BADGED.has(stop.status) && <AppointmentStatusBadge className="mt-1.5 self-start" status={stop.status} />}
        </span>
      </Link>
    </li>
  );
}

function NowMarker({ now }: { now: number }): ReactElement {
  const label = time(new Date(now));
  return (
    <li aria-label={`Now, ${label}`} className="group/item relative">
      <span
        aria-hidden="true"
        className={cn(RAIL, "top-0 bottom-0 group-first/item:top-1/2 group-last/item:bottom-1/2")}
      />
      <span aria-hidden="true" className={cn(ROW_GRID, "items-center py-1")}>
        <span className="nums w-[4.5rem] shrink-0 text-right font-semibold text-[13px] text-brand leading-5">
          {label}
        </span>
        <span className="relative z-10 flex size-5 shrink-0 items-center justify-center">
          <span className="size-2 rounded-full bg-brand" />
        </span>
        <span className="h-px min-w-0 flex-1 bg-brand/56" />
      </span>
    </li>
  );
}

/** Index the "now" line goes before: the first stop that starts later than now (or the end). */
function nowIndexOf(stops: readonly Appointment[], now: number): number {
  const index = stops.findIndex((stop) => new Date(stop.start).getTime() > now);
  return index === -1 ? stops.length : index;
}

/**
 * Today's stops in time order on a rail, with a line at the current time.
 * Finished stops go quiet, the stop in hand is highlighted, and every row
 * opens its visit or job.
 */
export function DayTimeline({
  stops,
  now,
  currentId,
}: {
  stops: readonly Appointment[];
  now: number;
  currentId: string | undefined;
}): ReactElement {
  const nowIndex = nowIndexOf(stops, now);
  return (
    <ol aria-label="Today's stops" className="-mx-2 flex flex-col">
      {stops.map((stop, index) => (
        <Fragment key={stop.id}>
          {index === nowIndex && <NowMarker now={now} />}
          <TimelineRow current={stop.id === currentId} index={index} stop={stop} />
        </Fragment>
      ))}
      {nowIndex === stops.length && <NowMarker now={now} />}
    </ol>
  );
}

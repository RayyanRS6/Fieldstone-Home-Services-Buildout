import { format, isSameDay, isToday } from "date-fns";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import type { ReactElement } from "react";
import { longDate, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Appointment } from "@/types";
import { IconButton } from "./icon-button";
import { appointmentsOn, isDropped } from "./selectors";
import { weekOf } from "./time";

/** Up to three dots: how full a day is at a glance. */
function loadDots(count: number): number {
  if (count === 0) return 0;
  if (count <= 3) return 1;
  if (count <= 7) return 2;
  return 3;
}

export interface WeekStripProps {
  date: Date;
  /** Appointments to count (filtered like the view). */
  appointments: readonly Appointment[];
  onSelect: (day: Date) => void;
  /** Previous / next week. */
  onStep: (direction: -1 | 1) => void;
  className?: string;
}

/** Seven day pills for the week in view, with dots for load — the phone's way to move between days. */
export function WeekStrip({ date, appointments, onSelect, onStep, className }: WeekStripProps): ReactElement {
  return (
    <div className={cn("-mx-2 flex items-center gap-0.5", className)} data-testid="schedule-week-strip">
      <IconButton className="shrink-0" icon={ChevronLeftIcon} label="Previous week" onClick={() => onStep(-1)} size="icon-sm" variant="ghost" />
      <div aria-label="Week" className="grid min-w-0 flex-1 grid-cols-7 gap-0.5" role="group">
        {weekOf(date).map((day) => {
          const count = appointmentsOn(appointments, day).filter((appointment) => !isDropped(appointment)).length;
          const selected = isSameDay(day, date);
          const today = isToday(day);
          return (
            <button
              aria-label={`${longDate(day)}, ${plural(count, "appointment")}`}
              aria-pressed={selected}
              className={cn(
                "flex h-16 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl text-center outline-none transition-[background-color,color,scale] duration-150 ease-(--ease-out-quint) focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.96]",
                selected ? "bg-foreground text-background" : "hover:bg-accent",
              )}
              key={day.getTime()}
              onClick={() => onSelect(day)}
              type="button"
            >
              <span className={cn("font-medium text-[11px] leading-4", selected ? "opacity-72" : "text-muted-foreground")}>
                {format(day, "EEEEE")}
              </span>
              <span className={cn("nums font-semibold text-base leading-5", !selected && today && "text-brand")}>
                {format(day, "d")}
              </span>
              <span aria-hidden="true" className="flex h-1.5 items-center gap-0.5">
                {Array.from({ length: loadDots(count) }, (_, index) => (
                  <span
                    className={cn("size-1 rounded-full", selected ? "bg-background/72" : "bg-muted-foreground/56")}
                    key={index}
                  />
                ))}
              </span>
            </button>
          );
        })}
      </div>
      <IconButton className="shrink-0" icon={ChevronRightIcon} label="Next week" onClick={() => onStep(1)} size="icon-sm" variant="ghost" />
    </div>
  );
}

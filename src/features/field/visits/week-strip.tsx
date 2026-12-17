import { differenceInCalendarWeeks, format, isSameDay, isSameMonth, startOfWeek } from "date-fns";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { MotionConfig, motion, type PanInfo, useReducedMotion } from "motion/react";
import type { ReactElement } from "react";
import { FieldIconButton } from "@/components/shell/field-screen";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { dayKey, weekDays } from "./schedule-model";

const EASE_OUT_QUINT = [0.22, 1, 0.36, 1] as const;
/** How far (px) or how fast (px/s) a swipe must go to turn the week. */
const SWIPE_DISTANCE = 48;
const SWIPE_VELOCITY = 420;

/** "This week" · "Next week" · "Last week" — undefined further out. */
function weekName(day: Date, today: Date): string | undefined {
  const diff = differenceInCalendarWeeks(day, today);
  if (diff === 0) return "This week";
  if (diff === 1) return "Next week";
  if (diff === -1) return "Last week";
  return undefined;
}

/** "Nov 29 – Dec 5" · "Dec 6 – 12" */
function weekRange(days: readonly Date[]): string {
  const first = days[0];
  const last = days[days.length - 1];
  if (!first || !last) return "";
  return isSameMonth(first, last)
    ? `${format(first, "MMM d")} – ${format(last, "d")}`
    : `${format(first, "MMM d")} – ${format(last, "MMM d")}`;
}

function DayPill({
  day,
  count,
  selected,
  isToday,
  layoutGroup,
  onSelect,
}: {
  day: Date;
  count: number;
  selected: boolean;
  isToday: boolean;
  layoutGroup: string;
  onSelect: (day: Date) => void;
}): ReactElement {
  const dots = Math.min(count, 3);
  return (
    <li className="min-w-0">
      <button
        aria-current={isToday ? "date" : undefined}
        aria-label={`${format(day, "EEEE, MMMM d")}${isToday ? ", today" : ""} · ${count > 0 ? plural(count, "stop") : "no stops"}`}
        aria-pressed={selected}
        className={cn(
          "relative flex h-16 w-full cursor-pointer select-none flex-col items-center justify-center gap-0.5 rounded-xl outline-none transition-[background-color,scale] duration-150 ease-(--ease-out-quint) focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.94]",
          !selected && "hover:bg-accent/60 active:bg-accent",
        )}
        onClick={() => onSelect(day)}
        type="button"
      >
        {selected && (
          <motion.span
            aria-hidden="true"
            className="absolute inset-0 rounded-xl bg-foreground"
            layoutId={layoutGroup}
            transition={{ duration: 0.22, ease: EASE_OUT_QUINT }}
          />
        )}
        <span
          className={cn(
            "relative text-xs leading-4",
            selected ? "text-background/72" : isToday ? "font-medium text-brand" : "text-muted-foreground",
          )}
        >
          {format(day, "EEE")}
        </span>
        <span
          className={cn(
            "nums relative font-semibold text-[17px] leading-6 tracking-tight",
            selected ? "text-background" : isToday ? "text-brand" : "text-foreground",
          )}
        >
          {format(day, "d")}
        </span>
        <span aria-hidden="true" className="relative flex h-1 items-center gap-0.5">
          {Array.from({ length: dots }, (_, index) => (
            <span
              className={cn(
                "size-1 rounded-full",
                selected ? (isToday ? "bg-brand" : "bg-background/64") : "bg-muted-foreground/56",
              )}
              key={index}
            />
          ))}
        </span>
      </button>
    </li>
  );
}

export interface WeekStripProps {
  selected: Date;
  today: Date;
  /** Stops that count on a day, by `dayKey`. */
  counts: ReadonlyMap<string, number>;
  onSelect: (day: Date) => void;
  /** -1 the week before, 1 the week after. */
  onShiftWeek: (direction: -1 | 1) => void;
  /** Which way the week last moved, so the new one slides in from that side. */
  direction: number;
}

/**
 * Seven day pills for the selected day's week — weekday, date and a dot per
 * stop (up to three). Tap a day, swipe or use the arrows to turn the week.
 */
export function WeekStrip({ selected, today, counts, onSelect, onShiftWeek, direction }: WeekStripProps): ReactElement {
  const reduceMotion = useReducedMotion();
  const days = weekDays(selected);
  const weekKey = dayKey(startOfWeek(selected));
  const name = weekName(selected, today);

  const onDragEnd = (_event: PointerEvent | MouseEvent | TouchEvent, info: PanInfo): void => {
    if (info.offset.x <= -SWIPE_DISTANCE || info.velocity.x <= -SWIPE_VELOCITY) onShiftWeek(1);
    else if (info.offset.x >= SWIPE_DISTANCE || info.velocity.x >= SWIPE_VELOCITY) onShiftWeek(-1);
  };

  return (
    <MotionConfig reducedMotion="user">
      <section aria-label="Week" className="-mx-1 flex flex-col gap-1">
        <div className="flex min-h-11 items-center gap-0.5 ps-2">
          <p className="nums min-w-0 flex-1 truncate text-[13px] text-muted-foreground leading-5">
            {name && <span className="font-medium text-foreground">{name} · </span>}
            {weekRange(days)}
          </p>
          <FieldIconButton icon={<ChevronLeftIcon />} label="Previous week" onClick={() => onShiftWeek(-1)} />
          <FieldIconButton icon={<ChevronRightIcon />} label="Next week" onClick={() => onShiftWeek(1)} />
        </div>
        <motion.div
          className="touch-pan-y"
          drag="x"
          dragConstraints={{ left: 0, right: 0 }}
          dragDirectionLock
          dragElastic={0.18}
          onDragEnd={onDragEnd}
        >
          <motion.ol
            animate={{ opacity: 1, x: 0 }}
            className="grid grid-cols-7 gap-1"
            initial={reduceMotion || direction === 0 ? false : { opacity: 0, x: direction * 32 }}
            key={weekKey}
            transition={{ duration: 0.22, ease: EASE_OUT_QUINT }}
          >
            {days.map((day) => (
              <DayPill
                count={counts.get(dayKey(day)) ?? 0}
                day={day}
                isToday={isSameDay(day, today)}
                key={dayKey(day)}
                layoutGroup={`week-strip-${weekKey}`}
                onSelect={onSelect}
                selected={isSameDay(day, selected)}
              />
            ))}
          </motion.ol>
        </motion.div>
      </section>
    </MotionConfig>
  );
}

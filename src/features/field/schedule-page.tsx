import { addDays, differenceInCalendarWeeks, format, isSameDay, startOfDay } from "date-fns";
import { useReducedMotion } from "motion/react";
import { type ReactElement, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { FieldScreen } from "@/components/shell/field-screen";
import { useNow } from "@/components/shell/sync-clock";
import { Button } from "@/components/ui/button";
import { countsTowardDay } from "@/features/field/lib/appointments";
import { useFieldMember, useWorkspaceSlice } from "@/store";
import { ComingUp } from "./visits/coming-up";
import { DayAgenda } from "./visits/day-agenda";
import { dayKey, parseDayKey, stopsByDay, upcomingDays } from "./visits/schedule-model";
import { WeekStrip } from "./visits/week-strip";

/** The selected day lives in `?day=yyyy-MM-dd`, so coming back from a visit lands on the same day. */
const DAY_PARAM = "day";

/**
 * My schedule — the signed-in technician's week: pick a day, see its stops in
 * time order, and look ahead at the next busy days.
 */
export default function FieldSchedulePage(): ReactElement {
  const now = useNow();
  // Stable while the calendar day lasts, so the lists below are not rebuilt on every clock tick.
  const todayMs = startOfDay(now).getTime();
  const today = useMemo(() => new Date(todayMs), [todayMs]);
  const member = useFieldMember();
  const appointments = useWorkspaceSlice("appointments");
  const [searchParams, setSearchParams] = useSearchParams();
  const dayParam = searchParams.get(DAY_PARAM);
  const selected = useMemo(() => parseDayKey(dayParam) ?? today, [dayParam, today]);
  // Which way the week last turned (-1 back, 1 forward, 0 a tap inside the week).
  const [direction, setDirection] = useState(0);
  const topRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();

  const byDay = useMemo(() => stopsByDay(appointments, member.id), [appointments, member.id]);
  const counts = useMemo(() => {
    const result = new Map<string, number>();
    for (const [key, stops] of byDay) result.set(key, stops.filter(countsTowardDay).length);
    return result;
  }, [byDay]);

  const selectedKey = dayKey(selected);
  const stops = byDay.get(selectedKey) ?? [];
  const upcoming = useMemo(() => upcomingDays(byDay, selected, today), [byDay, selected, today]);

  const select = (day: Date, { scroll = false }: { scroll?: boolean } = {}): void => {
    setDirection(Math.sign(differenceInCalendarWeeks(day, selected)));
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (isSameDay(day, today)) next.delete(DAY_PARAM);
        else next.set(DAY_PARAM, dayKey(day));
        return next;
      },
      { replace: true },
    );
    if (scroll) {
      topRef.current
        ?.closest("[data-scroll-root]")
        ?.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    }
  };

  const awayFromToday = !isSameDay(selected, today);

  return (
    <FieldScreen
      action={
        awayFromToday ? (
          <Button
            className="h-11 px-3 font-medium text-[15px] sm:h-11 sm:text-[15px]"
            onClick={() => select(today)}
            variant="ghost"
          >
            Today
          </Button>
        ) : undefined
      }
      subtitle={format(selected, "MMMM yyyy")}
      title="Schedule"
    >
      <div className="flex flex-col gap-5" ref={topRef}>
        <WeekStrip
          counts={counts}
          direction={direction}
          onSelect={(day) => select(day)}
          onShiftWeek={(step) => select(addDays(selected, step * 7))}
          selected={selected}
          today={today}
        />
        <DayAgenda
          day={selected}
          key={selectedKey}
          next={upcoming[0]}
          now={now}
          onSelect={(day) => select(day, { scroll: true })}
          stops={stops}
          today={today}
        />
      </div>
      <ComingUp days={upcoming} onSelect={(day) => select(day, { scroll: true })} today={today} />
    </FieldScreen>
  );
}

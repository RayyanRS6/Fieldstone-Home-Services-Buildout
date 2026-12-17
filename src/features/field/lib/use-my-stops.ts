import { startOfDay } from "date-fns";
import { useMemo } from "react";
import { useFieldMember, useWorkspaceSlice } from "@/store";
import type { Appointment, TeamMember } from "@/types";
import { type DaySummary, pickNextStop, stopsOn, stopsTomorrow, summarizeDay } from "./appointments";

export interface MyDay {
  member: TeamMember;
  /** All of today's stops in time order, cancelled ones included. */
  stops: Appointment[];
  /** The stop to work on now — undefined when nothing is left today. */
  next?: Appointment;
  summary: DaySummary;
  /** Tomorrow's stops in time order, cancelled ones left out. */
  tomorrow: Appointment[];
}

/**
 * The signed-in technician's day, live: completing or starting a stop
 * anywhere in the app moves it. Pass a ticking `now` (`useNow()` from
 * `@/components/shell/sync-clock`) so countdowns and the finish time follow
 * the clock.
 *
 * @example
 * const now = useNow();
 * const { next, summary } = useMyDay(now);
 */
export function useMyDay(now: number): MyDay {
  const member = useFieldMember();
  const appointments = useWorkspaceSlice("appointments");
  // Recompute the lists when the calendar day turns, not on every tick.
  const dayStart = startOfDay(now).getTime();

  const stops = useMemo(() => stopsOn(appointments, member.id, new Date(dayStart)), [appointments, member.id, dayStart]);
  const tomorrow = useMemo(
    () => stopsTomorrow(appointments, member.id, new Date(dayStart)),
    [appointments, member.id, dayStart],
  );
  const summary = useMemo(() => summarizeDay(stops, now), [stops, now]);

  return { member, stops, next: pickNextStop(stops), summary, tomorrow };
}

import { startOfDay } from "date-fns";
import { useMemo } from "react";
import { useNow } from "@/components/shell/sync-clock";
import { useWorkspaceSlice } from "@/store";
import type { Appointment, TeamMember } from "@/types";
import {
  type AgendaDay,
  agendaDays,
  applyFilters,
  appointmentsOn,
  boardMembers,
  fieldTeam,
  type ScheduleFilters,
} from "./selectors";

/** The agenda looks this far ahead. */
export const AGENDA_DAYS = 14;

export interface ScheduleData {
  /** Everyone who goes out on calls — what the team filter offers. */
  people: TeamMember[];
  /** People shown in "Who's where" (the team filter applied). */
  railPeople: TeamMember[];
  /** Every appointment that passes the filters. */
  filtered: Appointment[];
  /** …on the date in view. */
  day: Appointment[];
  /** …today, for the live panel. */
  today: Appointment[];
  /** Two weeks from the date in view, by day. */
  agenda: AgendaDay[];
  /** Columns of the day board. */
  members: TeamMember[];
  /** Stops per person on the date in view. */
  stopsByMember: Map<string, number>;
}

/** Everything the schedule shows, derived once from the store, the filters and the date. */
export function useScheduleData(filters: ScheduleFilters, date: Date): ScheduleData {
  const team = useWorkspaceSlice("team");
  const appointments = useWorkspaceSlice("appointments");
  const people = useMemo(() => fieldTeam(team, appointments), [team, appointments]);
  const filtered = useMemo(() => applyFilters(appointments, filters), [appointments, filters]);
  const day = useMemo(() => appointmentsOn(filtered, date), [filtered, date]);
  const todayStamp = startOfDay(useNow(60_000)).getTime();
  const today = useMemo(() => appointmentsOn(filtered, new Date(todayStamp)), [filtered, todayStamp]);
  const agenda = useMemo(() => agendaDays(filtered, date, AGENDA_DAYS), [filtered, date]);
  const members = useMemo(() => boardMembers(team, day, filters.memberIds), [team, day, filters.memberIds]);
  const railPeople = useMemo(
    () => (filters.memberIds.length > 0 ? people.filter((member) => filters.memberIds.includes(member.id)) : people),
    [people, filters.memberIds],
  );
  const stopsByMember = useMemo(() => {
    const counts = new Map<string, number>();
    for (const appointment of day) {
      for (const id of appointment.assigneeIds) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return counts;
  }, [day]);
  return { people, railPeople, filtered, day, today, agenda, members, stopsByMember };
}

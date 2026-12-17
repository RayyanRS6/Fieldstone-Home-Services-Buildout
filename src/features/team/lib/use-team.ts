/**
 * Memoised reads for the team screens. Everything is derived from the
 * workspace on the fly — nothing here keeps a copy of store data.
 */
import { startOfDay } from "date-fns";
import { useMemo } from "react";
import { useNow } from "@/components/shell/sync-clock";
import { useWorkspaceSlice } from "@/store";
import type { Appointment, TeamMember } from "@/types";
import {
  appointmentsByMember,
  buildRoster,
  type MemberSnapshot,
  type SellerStats,
  sellerStats,
  summarizeWorkload,
  type WorkloadSummary,
} from "./selectors";

/** The clock for the team screens: the now-line, "next stop" and today's counts follow it minute by minute. */
export function useTeamClock(): number {
  return useNow(60_000);
}

/** Every member's day and week, keyed by member id. Rebuilt when the team or the schedule changes, or the day turns. */
export function useRoster(now: number): Map<string, MemberSnapshot> {
  const team = useWorkspaceSlice("team");
  const appointments = useWorkspaceSlice("appointments");
  const day = startOfDay(now).getTime();
  return useMemo(() => buildRoster(team, appointments, day), [team, appointments, day]);
}

export function useWorkload(roster: ReadonlyMap<string, MemberSnapshot>, now: number): WorkloadSummary {
  const appointments = useWorkspaceSlice("appointments");
  const day = startOfDay(now).getTime();
  return useMemo(() => summarizeWorkload(roster, appointments, day), [roster, appointments, day]);
}

export function useSellerStats(now: number): SellerStats[] {
  const team = useWorkspaceSlice("team");
  const leads = useWorkspaceSlice("leads");
  const day = startOfDay(now).getTime();
  return useMemo(() => sellerStats(team, leads, day), [team, leads, day]);
}

/** One person's appointments in time order (empty for people who never go out). */
export function useMemberAppointments(member: TeamMember | undefined): Appointment[] {
  const appointments = useWorkspaceSlice("appointments");
  return useMemo(
    () => (member ? (appointmentsByMember(appointments).get(member.id) ?? []) : []),
    [appointments, member],
  );
}

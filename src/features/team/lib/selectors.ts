/**
 * Pure selectors behind the team screens. Each takes plain workspace records
 * plus `now`, so they stay cheap to memoise and easy to check in Node.
 */
import { addDays, format, isSameDay, isWeekend, startOfDay, startOfMonth } from "date-fns";
import { OPEN_STAGE_IDS } from "@/data/pipeline";
import { countsTowardDay, isOpenStop, LIVE_STATUSES } from "@/features/field/lib/appointments";
import type { Appointment, Job, JobStatus, Lead, PermissionGroup, PermissionKey, TeamMember } from "@/types";

const MINUTE = 60_000;
const DAY = 86_400_000;

/** A full working day. Booked beyond it, a person is overbooked. */
export const DAY_CAPACITY_MINUTES = 8 * 60;

export function appointmentMinutes(appointment: Pick<Appointment, "start" | "end">): number {
  return Math.max(0, (Date.parse(appointment.end) - Date.parse(appointment.start)) / MINUTE);
}

/** Every person's appointments, each list in time order. */
export function appointmentsByMember(appointments: readonly Appointment[]): Map<string, Appointment[]> {
  const byMember = new Map<string, Appointment[]>();
  for (const appointment of appointments) {
    for (const id of appointment.assigneeIds) {
      const list = byMember.get(id);
      if (list) list.push(appointment);
      else byMember.set(id, [appointment]);
    }
  }
  for (const list of byMember.values()) list.sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  return byMember;
}

/* ── One person's day ─────────────────────────────────────────────────── */

export interface MemberDay {
  /** The day's stops in time order, cancelled ones included so the day reads true. */
  stops: Appointment[];
  /** Stops that take time (cancelled ones left out). */
  count: number;
  minutes: number;
  /** Completed stops. */
  done: number;
  /** En route or on site right now. */
  current?: Appointment;
  /** The next open stop after the current one. */
  next?: Appointment;
}

export function memberDay(list: readonly Appointment[] | undefined, day: Date): MemberDay {
  const stops = (list ?? []).filter((appointment) => isSameDay(new Date(appointment.start), day));
  const counted = stops.filter(countsTowardDay);
  const current = stops.find((stop) => LIVE_STATUSES.has(stop.status));
  return {
    stops,
    count: counted.length,
    minutes: counted.reduce((sum, stop) => sum + appointmentMinutes(stop), 0),
    done: counted.filter((stop) => stop.status === "completed").length,
    current,
    next: stops.find((stop) => isOpenStop(stop) && !LIVE_STATUSES.has(stop.status)),
  };
}

export interface DayLoad {
  date: Date;
  /** "Thu, Dec 3" */
  label: string;
  count: number;
  minutes: number;
  /** Two stops that overlap in time. */
  overlap: boolean;
}

function dayLoad(list: readonly Appointment[] | undefined, date: Date): DayLoad {
  const stops = (list ?? []).filter((stop) => countsTowardDay(stop) && isSameDay(new Date(stop.start), date));
  let overlap = false;
  for (let i = 1; i < stops.length; i += 1) {
    if (Date.parse(stops[i].start) < Date.parse(stops[i - 1].end)) overlap = true;
  }
  return {
    date,
    label: format(date, "EEE, MMM d"),
    count: stops.length,
    minutes: stops.reduce((sum, stop) => sum + appointmentMinutes(stop), 0),
    overlap,
  };
}

/** Booked time per day for `days` days from `from` (inclusive). */
export function dayLoads(list: readonly Appointment[] | undefined, from: Date, days: number): DayLoad[] {
  const start = startOfDay(from);
  return Array.from({ length: days }, (_, index) => dayLoad(list, addDays(start, index)));
}

/* ── The roster ───────────────────────────────────────────────────────── */

export interface MemberSnapshot {
  member: TeamMember;
  today: MemberDay;
  /** The first open stop after today, within the week. */
  upcoming?: Appointment;
  /** Today and the next six days. */
  week: DayLoad[];
  weekMinutes: number;
}

export function buildRoster(team: readonly TeamMember[], appointments: readonly Appointment[], now: number): Map<string, MemberSnapshot> {
  const byMember = appointmentsByMember(appointments);
  const today = new Date(now);
  const tomorrow = addDays(startOfDay(today), 1).getTime();
  const weekEnd = tomorrow + 6 * DAY;
  return new Map(
    team.map((member) => {
      const list = byMember.get(member.id);
      const week = dayLoads(list, today, 7);
      const upcoming = list?.find((stop) => {
        const at = Date.parse(stop.start);
        return at >= tomorrow && at < weekEnd && isOpenStop(stop);
      });
      return [
        member.id,
        {
          member,
          today: memberDay(list, today),
          upcoming,
          week,
          weekMinutes: week.reduce((sum, day) => sum + day.minutes, 0),
        },
      ];
    }),
  );
}

/* ── Workload ─────────────────────────────────────────────────────────── */

export interface OverbookedDay {
  member: TeamMember;
  day: DayLoad;
}

export interface WorkloadSummary {
  /** Technicians, plus anyone else with bookings this week — busiest today first. */
  rows: MemberSnapshot[];
  /** Open appointments in the next seven days with nobody on them. */
  unassigned: Appointment[];
  /** Days someone is booked past a full day or into two places at once. */
  overbooked: OverbookedDay[];
  /** Technicians with nothing booked today. */
  free: TeamMember[];
  /** Stops today across the team (cancelled ones left out). */
  stopsToday: number;
  doneToday: number;
  /** Still to happen (or under way) today. */
  openToday: number;
  /** Technicians with at least one stop today. */
  techsOut: number;
  techs: number;
  /** Booked and available technician minutes over the seven days. */
  bookedMinutes: number;
  capacityMinutes: number;
}

export function summarizeWorkload(
  roster: ReadonlyMap<string, MemberSnapshot>,
  appointments: readonly Appointment[],
  now: number,
): WorkloadSummary {
  const snapshots = [...roster.values()];
  const rows = snapshots
    .filter(({ member, weekMinutes }) => member.role === "technician" || weekMinutes > 0)
    .toSorted(
      (a, b) =>
        b.today.minutes - a.today.minutes ||
        b.weekMinutes - a.weekMinutes ||
        a.member.name.localeCompare(b.member.name),
    );

  const from = startOfDay(new Date(now)).getTime();
  const until = from + 7 * DAY;
  const unassigned = appointments.filter((appointment) => {
    const start = Date.parse(appointment.start);
    return appointment.assigneeIds.length === 0 && isOpenStop(appointment) && start >= from && start < until;
  });

  const overbooked = rows.flatMap(({ member, week }) =>
    week.filter((day) => day.minutes > DAY_CAPACITY_MINUTES || day.overlap).map((day) => ({ member, day })),
  );

  const today = new Date(now);
  const todays = appointments.filter(
    (appointment) => countsTowardDay(appointment) && isSameDay(new Date(appointment.start), today),
  );
  const techs = snapshots.filter(({ member }) => member.role === "technician");
  return {
    rows,
    unassigned,
    overbooked,
    free: techs.filter(({ today: day }) => day.count === 0).map(({ member }) => member),
    stopsToday: todays.length,
    doneToday: todays.filter((appointment) => appointment.status === "completed").length,
    openToday: todays.filter(isOpenStop).length,
    techsOut: techs.filter(({ today: day }) => day.count > 0).length,
    techs: techs.length,
    bookedMinutes: techs.reduce((sum, row) => sum + row.weekMinutes, 0),
    // Weekdays only: a crew's week is Monday to Friday, weekend calls are extra.
    capacityMinutes: techs.length * weekdaysFrom(today, 7) * DAY_CAPACITY_MINUTES,
  };
}

function weekdaysFrom(from: Date, days: number): number {
  return Array.from({ length: days }, (_, index) => addDays(from, index)).filter((day) => !isWeekend(day)).length;
}

/** Completed stops per person between two moments (a crew job day counts for everyone on it). */
export function completedStopsByMember(appointments: readonly Appointment[], from: number, to: number): Map<string, number> {
  const counts = new Map<string, number>();
  for (const appointment of appointments) {
    if (appointment.status !== "completed") continue;
    const at = Date.parse(appointment.start);
    if (at < from || at >= to) continue;
    for (const id of appointment.assigneeIds) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

/* ── Sales ────────────────────────────────────────────────────────────── */

export interface SellerStats {
  member: TeamMember;
  openCount: number;
  openValue: number;
  wonCount: number;
  wonValue: number;
}

const OPEN_STAGES: ReadonlySet<string> = new Set(OPEN_STAGE_IDS);

export function isOpenLead(lead: Lead): boolean {
  return OPEN_STAGES.has(lead.stage);
}

/** Pipeline per person who owns leads: open value now, and what they won this month. */
export function sellerStats(team: readonly TeamMember[], leads: readonly Lead[], now: number): SellerStats[] {
  const monthStart = startOfMonth(new Date(now)).getTime();
  const byOwner = new Map<string, SellerStats>(
    team.map((member) => [member.id, { member, openCount: 0, openValue: 0, wonCount: 0, wonValue: 0 }]),
  );
  for (const lead of leads) {
    const entry = byOwner.get(lead.ownerId);
    if (!entry) continue;
    if (isOpenLead(lead)) {
      entry.openCount += 1;
      entry.openValue += lead.value;
    } else if (lead.stage === "won" && Date.parse(lead.stageEnteredAt) >= monthStart) {
      entry.wonCount += 1;
      entry.wonValue += lead.value;
    }
  }
  return [...byOwner.values()];
}

/* ── Jobs ─────────────────────────────────────────────────────────────── */

/** Unfinished job statuses, the ones under way first. */
const ACTIVE_JOB_STATUSES: readonly JobStatus[] = ["in_progress", "on_hold", "scheduled"];

/** Jobs a person leads or crews on that are not finished, the ones under way first. */
export function activeJobsFor(jobs: readonly Job[], memberId: string): Job[] {
  const rank = (job: Job): number => ACTIVE_JOB_STATUSES.indexOf(job.status);
  return jobs
    .filter((job) => rank(job) >= 0 && (job.leadTechId === memberId || job.crewIds.includes(memberId)))
    .toSorted((a, b) => rank(a) - rank(b) || Date.parse(a.scheduledStart) - Date.parse(b.scheduledStart));
}

/* ── Access ───────────────────────────────────────────────────────────── */

export interface AccessSummary {
  group: PermissionGroup;
  granted: PermissionGroup["permissions"];
  level: "full" | "partial" | "none";
}

export function accessByGroup(groups: readonly PermissionGroup[], keys: readonly PermissionKey[]): AccessSummary[] {
  const owned = new Set(keys);
  return groups.map((group) => {
    const granted = group.permissions.filter((permission) => owned.has(permission.key));
    return {
      group,
      granted,
      level: granted.length === 0 ? "none" : granted.length === group.permissions.length ? "full" : "partial",
    };
  });
}

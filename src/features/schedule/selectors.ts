/**
 * Pure derivations behind the schedule: who gets a column, how blocks share a
 * column, what overlaps, the day's numbers, who is where, the agenda and the
 * next free slot. No React here — the views memoise these.
 */
import { addDays, startOfDay } from "date-fns";
import { isOpenStop, LIVE_STATUSES } from "@/features/field/lib/appointments";
import type { Appointment, AppointmentStatus, AppointmentType, ModuleId, TeamMember } from "@/types";
import { atMinutes, minutesOfDay, SLOT_MINUTES, span } from "./time";

/* ── statuses ──────────────────────────────────────────────────────────── */

const DROPPED: ReadonlySet<AppointmentStatus> = new Set(["cancelled", "no_show"]);

/** Cancelled or a no-show: still on the board, struck through, never a conflict. */
export function isDropped(appointment: Appointment): boolean {
  return DROPPED.has(appointment.status);
}

/** Someone is on the way or on site. */
function isLive(appointment: Appointment): boolean {
  return LIVE_STATUSES.has(appointment.status);
}

/** Finished or fallen through: history, so it cannot be dragged. */
export function isLocked(appointment: Appointment): boolean {
  return appointment.status === "completed" || isDropped(appointment);
}

/* ── filters ───────────────────────────────────────────────────────────── */

export interface ScheduleFilters {
  /** Empty = everyone. */
  memberIds: string[];
  type: AppointmentType | "all";
  moduleId: ModuleId | "all";
}

export const NO_FILTERS: ScheduleFilters = { memberIds: [], type: "all", moduleId: "all" };

export function isFiltered(filters: ScheduleFilters): boolean {
  return filters.memberIds.length > 0 || filters.type !== "all" || filters.moduleId !== "all";
}

export function applyFilters(appointments: readonly Appointment[], filters: ScheduleFilters): Appointment[] {
  const people = filters.memberIds.length > 0 ? new Set(filters.memberIds) : undefined;
  return appointments.filter(
    (appointment) =>
      (filters.type === "all" || appointment.type === filters.type) &&
      (filters.moduleId === "all" || appointment.moduleId === filters.moduleId) &&
      (!people || appointment.assigneeIds.some((id) => people.has(id))),
  );
}

/**
 * What starts on `day` (its local calendar day): one range check per appointment — the page runs this over
 * every appointment for the day shown and for today after each change (`isSameDay` built two dates each).
 */
export function appointmentsOn(appointments: readonly Appointment[], day: Date): Appointment[] {
  const midnight = startOfDay(day);
  const from = midnight.getTime();
  const to = addDays(midnight, 1).getTime();
  return appointments.filter((appointment) => {
    const at = Date.parse(appointment.start);
    return at >= from && at < to;
  });
}

/* ── people ────────────────────────────────────────────────────────────── */

/**
 * The people the schedule is about: every technician, plus anyone else who
 * goes out on calls (sales consultants on site visits, an owner on a callback).
 */
export function fieldTeam(team: readonly TeamMember[], appointments: readonly Appointment[]): TeamMember[] {
  const booked = new Set(appointments.flatMap((appointment) => appointment.assigneeIds));
  return team.filter((member) => member.role === "technician" || booked.has(member.id));
}

/**
 * Columns of the day board: the people filtered for, else every technician
 * plus whoever else is booked that day — technicians first, each group in team order.
 */
export function boardMembers(
  team: readonly TeamMember[],
  dayAppointments: readonly Appointment[],
  memberIds: readonly string[],
): TeamMember[] {
  if (memberIds.length > 0) {
    const chosen = new Set(memberIds);
    return team.filter((member) => chosen.has(member.id));
  }
  const booked = new Set(dayAppointments.flatMap((appointment) => appointment.assigneeIds));
  return [
    ...team.filter((member) => member.role === "technician"),
    ...team.filter((member) => member.role !== "technician" && booked.has(member.id)),
  ];
}

/* ── laying out a column ───────────────────────────────────────────────── */

export interface PlacedAppointment {
  appointment: Appointment;
  /** Minutes past midnight. */
  start: number;
  end: number;
  /** Side-by-side position when blocks overlap: lane `lane` of `lanes`. */
  lane: number;
  lanes: number;
  /** Other active appointments of this person in the same window. */
  conflicts: Appointment[];
}

function overlaps(a: { start: number; end: number }, b: { start: number; end: number }): boolean {
  return a.start < b.end && b.start < a.end;
}

/**
 * Lays out one person's day: overlapping blocks share the width in lanes
 * (clusters of transitively overlapping blocks get the same lane count), and
 * every active block that overlaps another active block is flagged.
 */
export function placeColumn(appointments: readonly Appointment[]): PlacedAppointment[] {
  const items = appointments
    .map((appointment) => ({ appointment, ...span(appointment) }))
    .sort((a, b) => a.start - b.start || b.end - a.end);

  const placed: PlacedAppointment[] = [];
  let cluster: PlacedAppointment[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = -1;

  const closeCluster = (): void => {
    for (const item of cluster) item.lanes = laneEnds.length;
    cluster = [];
    laneEnds = [];
  };

  for (const item of items) {
    if (item.start >= clusterEnd) closeCluster();
    let lane = laneEnds.findIndex((end) => end <= item.start);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(item.end);
    } else {
      laneEnds[lane] = item.end;
    }
    const entry: PlacedAppointment = { ...item, lane, lanes: 1, conflicts: [] };
    cluster.push(entry);
    placed.push(entry);
    clusterEnd = Math.max(clusterEnd, item.end);
  }
  closeCluster();

  for (const entry of placed) {
    if (isDropped(entry.appointment)) continue;
    entry.conflicts = placed
      .filter((other) => other !== entry && !isDropped(other.appointment) && overlaps(entry, other))
      .map((other) => other.appointment);
  }
  return placed;
}

/** Booked time of active appointments, in minutes. */
export function bookedMinutes(appointments: readonly Appointment[]): number {
  return appointments.reduce((sum, appointment) => {
    if (isDropped(appointment)) return sum;
    const range = span(appointment);
    return sum + (range.end - range.start);
  }, 0);
}

/** The active appointments among `appointments` that `memberIds` already have between `start` and `end`. */
export function clashesWith(
  appointments: readonly Appointment[],
  memberIds: readonly string[],
  start: Date,
  end: Date,
  excludeId?: string,
): Appointment[] {
  if (memberIds.length === 0) return [];
  const people = new Set(memberIds);
  const from = start.getTime();
  const to = end.getTime();
  return appointments.filter(
    (appointment) =>
      appointment.id !== excludeId &&
      !isDropped(appointment) &&
      appointment.assigneeIds.some((id) => people.has(id)) &&
      Date.parse(appointment.start) < to &&
      from < Date.parse(appointment.end),
  );
}

/* ── the day's numbers ─────────────────────────────────────────────────── */

export interface DayCounts {
  /** Everything booked, cancelled and no-shows included. */
  total: number;
  /** Scheduled or confirmed, not started yet. */
  upcoming: number;
  enRoute: number;
  inProgress: number;
  completed: number;
  /** Cancelled or no-show. */
  dropped: number;
}

export function dayCounts(appointments: readonly Appointment[]): DayCounts {
  const counts: DayCounts = { total: appointments.length, upcoming: 0, enRoute: 0, inProgress: 0, completed: 0, dropped: 0 };
  for (const appointment of appointments) {
    if (appointment.status === "scheduled" || appointment.status === "confirmed") counts.upcoming += 1;
    else if (appointment.status === "en_route") counts.enRoute += 1;
    else if (appointment.status === "in_progress") counts.inProgress += 1;
    else if (appointment.status === "completed") counts.completed += 1;
    else counts.dropped += 1;
  }
  return counts;
}

/* ── who's where ───────────────────────────────────────────────────────── */

export type WhereState = "en_route" | "on_site" | "next" | "done" | "free" | "off";

export interface Whereabouts {
  member: TeamMember;
  state: WhereState;
  /** The stop they are on or heading to. */
  current?: Appointment;
  /** The next open stop after the current one. */
  next?: Appointment;
  /** Today's stops that count (cancelled ones left out). */
  stops: number;
  done: number;
}

const WHERE_ORDER: Record<WhereState, number> = { on_site: 0, en_route: 1, next: 2, done: 3, free: 4, off: 5 };

/**
 * Where each person is right now, from today's appointments: on site or on
 * the way (a live stop, or an open stop whose window holds `now`), else their
 * next stop, else done or free. Busiest first.
 */
export function whereabouts(members: readonly TeamMember[], today: readonly Appointment[], now: number): Whereabouts[] {
  return members
    .map((member): Whereabouts => {
      const mine = today
        .filter((appointment) => appointment.assigneeIds.includes(member.id) && !isDropped(appointment))
        .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
      const done = mine.filter((appointment) => appointment.status === "completed").length;
      const current =
        mine.find(isLive) ??
        mine.find(
          (appointment) => isOpenStop(appointment) && Date.parse(appointment.start) <= now && now < Date.parse(appointment.end),
        );
      const next = mine.find(
        (appointment) => appointment !== current && isOpenStop(appointment) && Date.parse(appointment.start) > now,
      );
      const later = next ?? mine.find((appointment) => appointment !== current && isOpenStop(appointment));
      let state: WhereState;
      if (current) state = current.status === "en_route" ? "en_route" : "on_site";
      else if (later) state = "next";
      else if (mine.length > 0) state = "done";
      else state = member.status === "off_duty" ? "off" : "free";
      return { member, state, current, next: later, stops: mine.length, done };
    })
    .sort((a, b) => WHERE_ORDER[a.state] - WHERE_ORDER[b.state]);
}

/* ── agenda ────────────────────────────────────────────────────────────── */

export interface AgendaDay {
  day: Date;
  appointments: Appointment[];
}

/** `days` days from `from`, each with its appointments in time order; empty days left out. */
export function agendaDays(appointments: readonly Appointment[], from: Date, days: number): AgendaDay[] {
  const first = startOfDay(from).getTime();
  const last = addDays(startOfDay(from), days).getTime();
  const byDay = new Map<number, Appointment[]>();
  for (const appointment of appointments) {
    const start = new Date(appointment.start);
    const key = startOfDay(start).getTime();
    if (key < first || key >= last) continue;
    const list = byDay.get(key);
    if (list) list.push(appointment);
    else byDay.set(key, [appointment]);
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => a - b)
    .map(([key, list]) => ({
      day: new Date(key),
      appointments: list.sort((a, b) => Date.parse(a.start) - Date.parse(b.start)),
    }));
}

/* ── finding a slot ────────────────────────────────────────────────────── */

/**
 * The first start on the half-hour grid, from `from` on, when none of
 * `memberIds` is booked for `duration` minutes inside business hours.
 * Weekends are skipped; looks two weeks ahead, then gives up with `from`.
 */
export function nextFreeSlot(
  appointments: readonly Appointment[],
  memberIds: readonly string[],
  from: Date,
  duration: number,
  hours: { start: number; end: number },
): Date {
  const open = hours.start * 60;
  const close = hours.end * 60;
  for (let offset = 0; offset < 14; offset += 1) {
    const day = addDays(startOfDay(from), offset);
    const weekday = day.getDay();
    if (offset > 0 && (weekday === 0 || weekday === 6)) continue;
    const earliest = offset === 0 ? Math.max(open, Math.ceil(minutesOfDay(from) / SLOT_MINUTES) * SLOT_MINUTES) : open;
    for (let minutes = earliest; minutes + duration <= close; minutes += SLOT_MINUTES) {
      const start = atMinutes(day, minutes);
      const end = atMinutes(day, minutes + duration);
      if (clashesWith(appointments, memberIds, start, end).length === 0) return start;
    }
  }
  return from;
}

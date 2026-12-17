/**
 * Selectors and lifecycle rules for a technician's stops (appointments). Pure
 * functions — the technician screens wrap them in hooks (`./use-my-stops`).
 */
import { addDays, isSameDay, isWithinInterval, startOfWeek, endOfWeek } from "date-fns";
import { paths } from "@/app/paths";
import type { Appointment, AppointmentStatus, Job, MemberStatus } from "@/types";

/** Still on the technician's plate: not done and not called off. */
export const OPEN_STATUSES: ReadonlySet<AppointmentStatus> = new Set(["scheduled", "confirmed", "en_route", "in_progress"]);

/** The technician has left for it or is working it. */
export const LIVE_STATUSES: ReadonlySet<AppointmentStatus> = new Set(["en_route", "in_progress"]);

export function isOpenStop(stop: Appointment): boolean {
  return OPEN_STATUSES.has(stop.status);
}

/** Done for the day's count: completed, or the customer was a no-show. */
export function isHandledStop(stop: Appointment): boolean {
  return stop.status === "completed" || stop.status === "no_show";
}

/** Cancelled stops stay on the timeline but are left out of the day's count. */
export function countsTowardDay(stop: Appointment): boolean {
  return stop.status !== "cancelled";
}

/** One person's appointments on one calendar day, in time order (the workspace keeps them ascending by start). */
export function stopsOn(appointments: readonly Appointment[], memberId: string, day: Date): Appointment[] {
  return appointments.filter((a) => a.assigneeIds.includes(memberId) && isSameDay(new Date(a.start), day));
}

/** Tomorrow's stops for one person, called-off ones left out. */
export function stopsTomorrow(appointments: readonly Appointment[], memberId: string, now: Date): Appointment[] {
  return stopsOn(appointments, memberId, addDays(now, 1)).filter(countsTowardDay);
}

/** The stop to work on now: one already under way, else the earliest open one. */
export function pickNextStop(stops: readonly Appointment[]): Appointment | undefined {
  return stops.find((a) => LIVE_STATUSES.has(a.status)) ?? stops.find(isOpenStop);
}

/**
 * A crew day: one of a job's own days on site, worked from the job screen.
 * Maintenance and follow-up stops are visits even when they belong to a job —
 * a warranty callback on a finished job opens the visit screen and closes
 * through its completion flow.
 */
export function isCrewDay<T extends Pick<Appointment, "type" | "jobId">>(stop: T): stop is T & { jobId: string } {
  return stop.type === "job" && stop.jobId !== undefined;
}

/** Where a stop opens in the technician app: a crew day opens its job, everything else the visit. */
export function stopPath(stop: Pick<Appointment, "id" | "type" | "jobId">): string {
  return isCrewDay(stop) ? paths.field.job(stop.jobId) : paths.field.appointment(stop.id);
}

/**
 * More of the job is still ahead after this crew day: another crew day is
 * booked later and tasks are left. Such a day ends with "Finish for today";
 * the job itself is completed on its last day.
 */
export function hasLaterCrewDay(appointments: readonly Appointment[], stop: Appointment, job: Job | undefined): boolean {
  if (!isCrewDay(stop) || !job) return false;
  // Every task ticked: the job is ready to complete today, whatever else is booked.
  if (job.tasks.length > 0 && job.tasks.every((task) => task.done)) return false;
  const start = new Date(stop.start).getTime();
  return appointments.some(
    (other) =>
      other.id !== stop.id &&
      other.jobId === stop.jobId &&
      other.type === "job" &&
      other.status !== "cancelled" &&
      new Date(other.start).getTime() > start,
  );
}

/* ── lifecycle ─────────────────────────────────────────────────────────── */

/**
 * The one thing to do next with a stop:
 * scheduled / confirmed → "On my way" (en_route) → "Start" (in_progress) → "Complete" (opens the visit or job),
 * or "Finish for today" (closes the stop) on a crew day with more of the job still to come.
 */
export type StopStep =
  | { kind: "status"; status: "en_route" | "in_progress"; label: string; memberStatus: MemberStatus }
  | { kind: "finish"; label: string }
  | { kind: "complete"; to: string; label: string };

export function nextStep(stop: Appointment, { laterCrewDay = false }: { laterCrewDay?: boolean } = {}): StopStep | undefined {
  const crewDay = isCrewDay(stop);
  switch (stop.status) {
    case "scheduled":
    case "confirmed":
      return { kind: "status", status: "en_route", label: "On my way", memberStatus: "en_route" };
    case "en_route":
      return {
        kind: "status",
        status: "in_progress",
        label: crewDay ? "Start job" : "Start visit",
        memberStatus: "on_job",
      };
    case "in_progress":
      if (crewDay && laterCrewDay) return { kind: "finish", label: "Finish for today" };
      return { kind: "complete", to: stopPath(stop), label: crewDay ? "Complete job" : "Complete visit" };
    default:
      return undefined;
  }
}

/* ── timing ────────────────────────────────────────────────────────────── */

const MINUTE = 60_000;

/** 25 → "25 min" · 70 → "1 hr 10 min" · 120 → "2 hr" */
export function minutesPhrase(minutes: number): string {
  const total = Math.max(1, Math.round(minutes));
  if (total < 60) return `${total} min`;
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return rest ? `${hours} hr ${rest} min` : `${hours} hr`;
}

export interface StopTiming {
  /** "in 25 min" · "now" · "running 10 min late" · "35 min left" · "15 min over" */
  label: string;
  /** Behind schedule: late to arrive, or running past the window. */
  late: boolean;
}

/**
 * Countdown for an open stop, relative to `now` (ms). Undefined once the stop is closed. A stop started early
 * never has more left than its planned length: a 4½-hour job started two hours early reads "4 hr 30 min left".
 */
export function stopTiming(stop: Appointment, now: number): StopTiming | undefined {
  if (!isOpenStop(stop)) return undefined;
  const start = new Date(stop.start).getTime();
  const end = new Date(stop.end).getTime();
  if (stop.status === "in_progress") {
    const left = Math.min(end - now, end - start) / MINUTE;
    return left >= 1
      ? { label: `${minutesPhrase(left)} left`, late: false }
      : { label: `${minutesPhrase(-left)} over`, late: true };
  }
  const until = (start - now) / MINUTE;
  if (until >= 1) return { label: `in ${minutesPhrase(until)}`, late: false };
  if (until > -2) return { label: "now", late: false };
  return { label: `running ${minutesPhrase(-until)} late`, late: true };
}

/* ── the day ───────────────────────────────────────────────────────────── */

export interface DaySummary {
  /** Stops that count (cancelled ones left out). */
  total: number;
  /** Completed or no-show. */
  done: number;
  /** Still open. */
  remaining: number;
  /**
   * When the last open stop should wrap up, walking the open stops from `now`:
   * a late start pushes everything after it, and a stop under way ends when its
   * countdown (`stopTiming`) does. Undefined when nothing is open.
   */
  finishAt?: Date;
}

export function summarizeDay(stops: readonly Appointment[], now: number): DaySummary {
  const counted = stops.filter(countsTowardDay);
  const open = counted.filter(isOpenStop);
  let cursor = now;
  for (const stop of open) {
    const start = new Date(stop.start).getTime();
    const end = new Date(stop.end).getTime();
    // Under way: no later than its planned length from now, the same cap as its "… left" countdown.
    cursor =
      stop.status === "in_progress"
        ? Math.max(cursor, Math.min(end, now + (end - start)))
        : Math.max(cursor, start) + (end - start);
  }
  return {
    total: counted.length,
    done: counted.filter(isHandledStop).length,
    remaining: open.length,
    finishAt: open.length > 0 ? new Date(cursor) : undefined,
  };
}

/* ── the week ──────────────────────────────────────────────────────────── */

export interface WeekCounts {
  /** Site visits, maintenance and follow-ups completed this calendar week. */
  visits: number;
  /** Jobs this person led or crewed on that were finished this calendar week. */
  jobs: number;
}

export function countThisWeek(
  appointments: readonly Appointment[],
  jobs: readonly Job[],
  memberId: string,
  now: Date,
): WeekCounts {
  const week = { start: startOfWeek(now), end: endOfWeek(now) };
  const visits = appointments.filter(
    (a) =>
      a.type !== "job" &&
      a.status === "completed" &&
      a.assigneeIds.includes(memberId) &&
      isWithinInterval(new Date(a.start), week),
  ).length;
  const finished = jobs.filter(
    (j) =>
      (j.leadTechId === memberId || j.crewIds.includes(memberId)) &&
      j.completedAt !== undefined &&
      isWithinInterval(new Date(j.completedAt), week),
  ).length;
  return { visits, jobs: finished };
}

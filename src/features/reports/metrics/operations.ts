/**
 * Operations: the schedule (appointments on record, a few weeks either side of
 * today), monthly volumes from the period engine, and how long and how
 * reliably the work gets done.
 */
import { addDays, format, startOfDay, startOfWeek } from "date-fns";
import type { MonthTotals } from "@/features/dashboard/period";
import { ratio } from "@/features/dashboard/period";
import type { Appointment, AppointmentStatus, AppointmentType, Job, TeamMember } from "@/types";
import { completedJobs, finishedMonths, whole } from "../scope";

const HOUR = 3_600_000;

export type StatusGroup = "completed" | "booked" | "no_show" | "cancelled";

const STATUS_GROUP: Record<AppointmentStatus, StatusGroup> = {
  scheduled: "booked",
  confirmed: "booked",
  en_route: "booked",
  in_progress: "booked",
  completed: "completed",
  no_show: "no_show",
  cancelled: "cancelled",
};

export type AppointmentWeek = Record<AppointmentType | StatusGroup, number> & {
  /** "Nov 23–29" — the days of the week the schedule on record covers. */
  label: string;
  current: boolean;
  total: number;
};

/** "Nov 23–29" · "Nov 30–Dec 6" */
function daySpan(from: Date, to: Date): string {
  if (from.toDateString() === to.toDateString()) return format(from, "MMM d");
  return `${format(from, "MMM d")}–${format(to, from.getMonth() === to.getMonth() ? "d" : "MMM d")}`;
}

/**
 * Appointments on record per week (Monday first), by type and by status. The
 * schedule on record starts and ends mid-week, so the outer weeks are labelled
 * with the days they cover ("Nov 20–22") rather than read as a quiet week.
 */
export function appointmentWeeks(appointments: readonly Appointment[], now: number): AppointmentWeek[] {
  if (appointments.length === 0) return [];
  const starts = appointments.map((appointment) => Date.parse(appointment.start));
  const firstDay = startOfDay(Math.min(...starts));
  const lastDay = startOfDay(Math.max(...starts));
  const first = startOfWeek(firstDay, { weekStartsOn: 1 });
  const last = startOfWeek(lastDay, { weekStartsOn: 1 });
  const thisWeek = startOfWeek(now, { weekStartsOn: 1 }).getTime();
  const weeks: AppointmentWeek[] = [];
  for (let week = first; week.getTime() <= last.getTime(); week = addDays(week, 7)) {
    const sunday = addDays(week, 6);
    weeks.push({
      label: daySpan(week < firstDay ? firstDay : week, sunday > lastDay ? lastDay : sunday),
      current: week.getTime() === thisWeek,
      total: 0,
      site_visit: 0,
      job: 0,
      maintenance: 0,
      follow_up: 0,
      completed: 0,
      booked: 0,
      no_show: 0,
      cancelled: 0,
    });
  }
  appointments.forEach((appointment, index) => {
    const week = Math.round((startOfWeek(starts[index], { weekStartsOn: 1 }).getTime() - first.getTime()) / (7 * 24 * HOUR));
    const row = weeks[week];
    if (!row) return;
    row.total += 1;
    row[appointment.type] += 1;
    row[STATUS_GROUP[appointment.status]] += 1;
  });
  return weeks;
}

export interface Reliability {
  /** Appointments that have started. */
  due: number;
  completed: number;
  noShows: number;
  cancelled: number;
  /** Average of the technicians' on-time arrival rates. */
  onTimeArrival: number | undefined;
  technicians: number;
  /** Completed jobs that finished by their scheduled end. */
  finishedOnSchedule: number;
  finished: number;
}

export function reliability(
  appointments: readonly Appointment[],
  jobs: readonly Job[],
  technicians: readonly TeamMember[],
  now: number,
): Reliability {
  const due = appointments.filter((appointment) => Date.parse(appointment.start) <= now);
  const finished = completedJobs(jobs);
  const rated = technicians.filter((member) => member.stats.jobsCompleted > 0 || member.stats.visitsCompleted > 0);
  return {
    due: due.length,
    completed: due.filter((appointment) => appointment.status === "completed").length,
    noShows: due.filter((appointment) => appointment.status === "no_show").length,
    cancelled: due.filter((appointment) => appointment.status === "cancelled").length,
    onTimeArrival:
      rated.length > 0 ? rated.reduce((sum, member) => sum + member.stats.onTimeRate, 0) / rated.length : undefined,
    technicians: rated.length,
    finishedOnSchedule: finished.filter(
      (job) => Date.parse(job.completedAt ?? "") <= Date.parse(job.scheduledEnd),
    ).length,
    finished: finished.length,
  };
}

export interface VolumeMonth {
  label: string;
  visits: number;
  jobs: number;
  /** Site visits ÷ new leads. */
  visitRate: number;
}

export function volumeMonths(months: readonly MonthTotals[]): VolumeMonth[] {
  return finishedMonths(months).map((month) => ({
    label: month.label,
    visits: whole(month.siteVisits),
    jobs: whole(month.jobsCompleted),
    visitRate: ratio(month.siteVisits, month.leads),
  }));
}

export interface DurationRow {
  key: string;
  label: string;
  color?: string;
  /** Average hours from scheduled start to completion. */
  hours: number;
  jobs: number;
}

/** Average time from a job's scheduled start to its completion, per group. */
export function jobDurations(
  jobs: readonly Job[],
  groupOf: (job: Job) => { key: string; label: string; color?: string } | undefined,
): DurationRow[] {
  const rows = new Map<string, DurationRow & { total: number }>();
  for (const job of completedJobs(jobs)) {
    const span = Date.parse(job.completedAt ?? "") - Date.parse(job.scheduledStart);
    const group = groupOf(job);
    if (!group || !Number.isFinite(span) || span <= 0) continue;
    const row = rows.get(group.key) ?? { ...group, hours: 0, jobs: 0, total: 0 };
    row.jobs += 1;
    row.total += span / HOUR;
    rows.set(group.key, row);
  }
  return [...rows.values()]
    .map(({ total, ...row }) => ({ ...row, hours: total / row.jobs }))
    .toSorted((a, b) => b.hours - a.hours);
}

/** "3.5 h" · "1.6 days" */
export function durationText(hours: number): string {
  return hours < 24 ? `${hours.toFixed(1)} h` : `${(hours / 24).toFixed(1)} days`;
}

export interface BusyRow {
  /** "Mon" */
  day: string;
  /** "Monday" */
  dayName: string;
  cells: { label: string; value: number }[];
}

export interface BusyGrid {
  /** Column headings: "7 AM", "9 AM", "11 AM" … */
  blocks: string[];
  rows: BusyRow[];
  peak: { day: string; block: string; count: number } | undefined;
  total: number;
  /** Cancelled appointments, left out of the grid (the appointments chart counts them). */
  cancelled: number;
}

const DAYS = [
  ["Mon", "Monday"],
  ["Tue", "Tuesday"],
  ["Wed", "Wednesday"],
  ["Thu", "Thursday"],
  ["Fri", "Friday"],
  ["Sat", "Saturday"],
  ["Sun", "Sunday"],
] as const;

/** 7 → "7 AM", 13 → "1 PM". */
function hourLabel(hour: number): string {
  return `${((hour + 11) % 12) + 1} ${hour % 24 < 12 ? "AM" : "PM"}`;
}

/** Appointments per weekday and two-hour block of the business day. Sunday shows only when work happens on it. */
export function busyGrid(appointments: readonly Appointment[], hours: { start: number; end: number }): BusyGrid {
  const live = appointments.filter((appointment) => appointment.status !== "cancelled");
  const blockStarts: number[] = [];
  for (let hour = hours.start; hour < hours.end; hour += 2) blockStarts.push(hour);
  if (blockStarts.length === 0) blockStarts.push(hours.start);

  const counts = DAYS.map(() => blockStarts.map(() => 0));
  for (const appointment of live) {
    const start = new Date(appointment.start);
    const day = (start.getDay() + 6) % 7;
    const block = Math.min(blockStarts.length - 1, Math.max(0, Math.floor((start.getHours() - hours.start) / 2)));
    counts[day][block] += 1;
  }

  let peak: BusyGrid["peak"];
  const rows = DAYS.flatMap(([day, dayName], index): BusyRow[] => {
    if (index === 6 && counts[6].every((count) => count === 0)) return [];
    return [
      {
        day,
        dayName,
        cells: blockStarts.map((hour, block) => {
          const value = counts[index][block];
          const span = `${hourLabel(hour)} – ${hourLabel(Math.min(hour + 2, hours.end))}`;
          if (value > (peak?.count ?? 0)) peak = { day: dayName, block: span, count: value };
          return { label: `${dayName}, ${span}`, value };
        }),
      },
    ];
  });

  return { blocks: blockStarts.map(hourLabel), rows, peak, total: live.length, cancelled: appointments.length - live.length };
}

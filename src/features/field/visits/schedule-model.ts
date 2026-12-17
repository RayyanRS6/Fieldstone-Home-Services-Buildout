/**
 * The technician's week, as pure functions: which days have stops, what a day
 * adds up to, and which days are coming up. `schedule-page.tsx` wraps them in
 * memoised hooks.
 */
import { addDays, differenceInCalendarDays, format, isValid, parse, startOfDay, startOfWeek } from "date-fns";
import { countsTowardDay } from "@/features/field/lib/appointments";
import { duration, plural, time } from "@/lib/format";
import type { Appointment } from "@/types";

/** "2026-12-03" — how a calendar day is keyed in maps and in the `?day=` param. */
export function dayKey(day: Date): string {
  return format(day, "yyyy-MM-dd");
}

/** Reads a `?day=` value back; undefined when it is missing or malformed. */
export function parseDayKey(value: string | null): Date | undefined {
  if (!value) return undefined;
  const day = parse(value, "yyyy-MM-dd", new Date());
  return isValid(day) ? startOfDay(day) : undefined;
}

/** Weeks start on Sunday, like the rest of the app's "this week" and US wall calendars. */
export function weekDays(day: Date): Date[] {
  const start = startOfWeek(day);
  return Array.from({ length: 7 }, (_, index) => addDays(start, index));
}

/** One person's appointments grouped by calendar day (time order is kept: the workspace sorts by start). */
export function stopsByDay(appointments: readonly Appointment[], memberId: string): Map<string, Appointment[]> {
  const byDay = new Map<string, Appointment[]>();
  for (const appointment of appointments) {
    if (!appointment.assigneeIds.includes(memberId)) continue;
    const key = dayKey(new Date(appointment.start));
    const list = byDay.get(key);
    if (list) list.push(appointment);
    else byDay.set(key, [appointment]);
  }
  return byDay;
}

export function stopMinutes(stop: Pick<Appointment, "start" | "end">): number {
  return Math.max(0, (new Date(stop.end).getTime() - new Date(stop.start).getTime()) / 60_000);
}

export interface AgendaSummary {
  /** Stops that count (cancelled ones left out). */
  count: number;
  cancelled: number;
  bookedMinutes: number;
  firstStart?: string;
}

export function summarizeAgenda(stops: readonly Appointment[]): AgendaSummary {
  const counted = stops.filter(countsTowardDay);
  return {
    count: counted.length,
    cancelled: stops.length - counted.length,
    bookedMinutes: counted.reduce((sum, stop) => sum + stopMinutes(stop), 0),
    firstStart: counted[0]?.start,
  };
}

/** "5 stops · 6h 30m booked · first at 8:00 AM" · "Nothing booked · 1 cancelled" */
export function agendaSummaryLine(summary: AgendaSummary): string {
  const parts =
    summary.count === 0
      ? ["Nothing booked"]
      : [plural(summary.count, "stop"), `${duration(summary.bookedMinutes)} booked`];
  if (summary.count > 0 && summary.firstStart) parts.push(`first at ${time(summary.firstStart)}`);
  if (summary.cancelled > 0) parts.push(`${summary.cancelled} cancelled`);
  return parts.join(" · ");
}

/** "Today" · "Tomorrow" · "Yesterday" — undefined for any other day. */
export function relativeDayName(day: Date, today: Date): string | undefined {
  const diff = differenceInCalendarDays(day, today);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return undefined;
}

export interface UpcomingDay {
  day: Date;
  /** The day's stops that count, in time order. */
  stops: Appointment[];
}

/**
 * The next days with stops after `after` (never before today), up to `limit`
 * days, looking `horizon` days ahead — "Coming up" on the schedule.
 */
export function upcomingDays(
  byDay: ReadonlyMap<string, Appointment[]>,
  after: Date,
  today: Date,
  { limit = 4, horizon = 21 }: { limit?: number; horizon?: number } = {},
): UpcomingDay[] {
  const from = differenceInCalendarDays(after, today) < 0 ? addDays(today, -1) : after;
  const days: UpcomingDay[] = [];
  for (let offset = 1; offset <= horizon && days.length < limit; offset += 1) {
    const day = addDays(startOfDay(from), offset);
    const stops = (byDay.get(dayKey(day)) ?? []).filter(countsTowardDay);
    if (stops.length > 0) days.push({ day, stops });
  }
  return days;
}

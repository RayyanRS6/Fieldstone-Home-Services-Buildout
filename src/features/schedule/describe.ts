/** The page description: a live one-line summary of what is in view. */
import { addDays, isToday } from "date-fns";
import { longDate, number, plural, shortDate } from "@/lib/format";
import type { Appointment } from "@/types";
import { type AgendaDay, appointmentsOn, dayCounts, isDropped } from "./selectors";
import { weekOf } from "./time";

/** "Thu, Dec 3 · 11 appointments · 4 completed · 1 cancelled" */
export function describeDay(date: Date, appointments: readonly Appointment[]): string {
  const counts = dayCounts(appointments);
  const day = longDate(date);
  if (counts.total === 0) return `${day} · Nothing booked`;
  const parts = [day, plural(counts.total, "appointment")];
  if (counts.completed > 0) parts.push(`${number(counts.completed)} completed`);
  if (counts.enRoute + counts.inProgress > 0) parts.push(`${number(counts.enRoute + counts.inProgress)} under way`);
  if (counts.dropped > 0) parts.push(`${number(counts.dropped)} cancelled`);
  return parts.join(" · ");
}

/** "Nov 30 – Dec 6 · 54 appointments" (cancellations left out) */
export function describeWeek(date: Date, appointments: readonly Appointment[]): string {
  const days = weekOf(date);
  const perDay = days.map((day) => appointmentsOn(appointments, day).filter((appointment) => !isDropped(appointment)).length);
  const total = perDay.reduce((sum, count) => sum + count, 0);
  const range = `${shortDate(days[0])} – ${shortDate(days[6])}`;
  if (total === 0) return `${range} · Nothing booked`;
  return `${range} · ${plural(total, "appointment")}`;
}

/** "Next 14 days from Thu, Dec 3 · 63 appointments on 10 days" */
export function describeAgenda(date: Date, agenda: readonly AgendaDay[], days: number): string {
  const from = isToday(date) ? "today" : longDate(date);
  const total = agenda.reduce((sum, day) => sum + day.appointments.length, 0);
  const span = `${shortDate(date)} – ${shortDate(addDays(date, days - 1))}`;
  if (total === 0) return `${span} · Nothing booked`;
  return `${days} days from ${from} · ${plural(total, "appointment")} on ${plural(agenda.length, "day")}`;
}
